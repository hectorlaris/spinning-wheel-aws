# Design Document: Spinning Wheel

## Overview

A real-time, session-isolated spinning wheel for live events. The presenter opens `index.html`, which generates a unique `sessionId`, displays a QR code linking to `register.html?sessionId=<id>`, and connects to a WebSocket API. Participants scan the QR code, enter their name on the mobile-friendly `register.html`, and their name appears on the wheel in real time. The presenter spins the wheel; when it stops, the winner is broadcast to all participants via WebSocket — the winner sees a celebration, others see who won. A Clear button resets all names for a fresh draw.

All infrastructure is defined in an AWS SAM template (`infra/template.yaml`) and deployed with the `workshop` profile in `us-east-1`. The existing S3 + CloudFront hosting is migrated into the SAM template alongside the new serverless backend.

## Architecture

```
Participants (mobile)          Presenter (desktop)
      │                               │
      │  HTTPS (register.html)        │  HTTPS (index.html)
      ▼                               ▼
CloudFront Distribution (us-east-1, HTTPS only)
      │                               │
      ▼                               ▼
S3 Bucket (private)          API Gateway (HTTP + WebSocket)
  index.html                         │
  register.html              ┌───────┴────────┐
                             │                │
                      REST API           WebSocket API
                      POST /register     $connect
                      DELETE /register   $disconnect
                             │           $default
                             ▼                │
                      Register_Lambda   Connect_Lambda
                             │                │
                             ▼                ▼
                      Registrations_Table  Connections_Table
                             │
                             └──► Broadcast_Lambda ──► WebSocket connections
```

```mermaid
graph TD
    Participant["Participant (mobile)\nregister.html"] -->|HTTPS| CF["CloudFront Distribution"]
    Presenter["Presenter (desktop)\nindex.html"] -->|HTTPS| CF
    CF -->|OAC| S3["S3 Bucket\nindex.html, register.html"]
    Presenter -->|WebSocket| WSAPI["WebSocket API\n(API Gateway)"]
    Participant -->|WebSocket| WSAPI
    Participant -->|POST /register\nDELETE /register| RESTAPI["REST API\n(API Gateway)"]
    RESTAPI --> RegLambda["Register_Lambda"]
    WSAPI --> ConnLambda["Connect_Lambda"]
    RegLambda --> RegTable["Registrations_Table\n(DynamoDB + TTL)"]
    ConnLambda --> ConnTable["Connections_Table\n(DynamoDB + TTL)"]
    RegLambda --> BroadcastLambda["Broadcast_Lambda"]
    BroadcastLambda --> ConnTable
    BroadcastLambda -->|postToConnection| WSAPI
```

### Key Design Decisions

- **Session isolation via `sessionId`**: A UUID generated client-side on page load and stored in `sessionStorage`. All DynamoDB keys and WebSocket broadcasts are scoped to this ID.
- **SAM template**: Replaces the standalone CloudFormation template. All resources (S3, CloudFront, API Gateway, Lambda, DynamoDB) are in one `infra/template.yaml`.
- **Dynamic names**: The static `NAMES` array is removed. Names come exclusively from the Registrations_Table via WebSocket on connect and via `name-added` events thereafter.
- **TTL on DynamoDB**: Both tables have a `ttl` attribute (Unix epoch seconds). Records expire automatically, avoiding manual cleanup.
- **Broadcast_Lambda**: Invoked synchronously by Register_Lambda after a write. Iterates Connections_Table for the session and calls `ApiGatewayManagementApi.postToConnection`. Stale connections (410 Gone) are deleted.
- **QR code**: Generated client-side using the `qrcode` library loaded from a CDN (no build step required).

## Components and Interfaces

### index.html — Presenter Page

Responsibilities:
- Generate/retrieve `sessionId` from `sessionStorage`.
- Render the spinning wheel on a `<canvas>` element.
- Display a QR code encoding `https://<domain>/register.html?sessionId=<id>`.
- Connect to the WebSocket API; handle `name-added`, `names-cleared`, and `winner` messages.
- On connect, request the current name list for the session.
- Provide Spin and Clear buttons.
- On spin completion, call `POST /winner` (or send a WebSocket message) to broadcast the winner.

### register.html — Participant Registration Page

Responsibilities:
- Read `sessionId` from the URL query string.
- Display a name input and submit button (mobile-friendly).
- On submit: `POST /register` with `{ sessionId, name }`.
- On success: connect to WebSocket API with `sessionId`; display confirmation.
- On `winner` message: show celebration if winner matches own name, otherwise show winner name.

### Canvas Wheel Renderer

```
drawWheel(names: string[], currentAngle: number) → void
```

- Clears the canvas.
- If `names` is empty, draws a placeholder circle with instructional text.
- Divides 2π into `N` equal arcs (one per name).
- For each slot: fills the arc with a color from the palette, strokes a border, draws the label text rotated to the arc's midpoint.

### computeWinnerIndex

```
computeWinnerIndex(angle: number, n: number) → number
```

Pure function. Returns the slot index (0-based) aligned with the pointer (right side, 0 radians) for a given cumulative rotation angle.

```js
const normalized = ((angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
const slotAngle = (2 * Math.PI) / n;
return Math.floor((2 * Math.PI - normalized) / slotAngle) % n;
```

### Spin Controller

```
spin(names: string[]) → void
```

- Guards: `isSpinning` flag; fewer than 2 names → show message and return.
- Picks `winnerIndex` via `Math.random()`.
- Computes `targetAngle` (5–8 full rotations + alignment offset).
- Disables Spin_Button and Clear_Button.
- Runs `requestAnimationFrame` loop with cubic ease-out.
- On completion: calls `drawWheel`, shows winner name, re-enables buttons, sends winner broadcast via WebSocket.

### Register_Lambda

Runtime: Node.js 20.x

Routes:
- `POST /register`: Validates `sessionId` and `name` (non-empty, ≤ 64 chars). Writes to Registrations_Table with TTL = now + 24 h. Invokes Broadcast_Lambda with `{ type: "name-added", sessionId, name }`. Returns 201.
- `DELETE /register`: Deletes all items for `sessionId` from Registrations_Table. Invokes Broadcast_Lambda with `{ type: "names-cleared", sessionId }`. Returns 204.

### Connect_Lambda

Runtime: Node.js 20.x

Routes:
- `$connect`: Stores `{ connectionId, sessionId, ttl }` in Connections_Table. Returns 200.
- `$disconnect`: Deletes the connection record. Returns 200.
- `$default`: If message type is `get-names`, queries Registrations_Table for the session and sends the list back to the requesting connection only.

### Broadcast_Lambda

Runtime: Node.js 20.x

Invoked synchronously by Register_Lambda and by the presenter's WebSocket message (winner broadcast).

- Queries Connections_Table for all connections with the given `sessionId`.
- For each connection, calls `ApiGatewayManagementApi.postToConnection`.
- On 410 GoneException: deletes the stale connection record from Connections_Table.

### REST API (API Gateway HTTP API)

| Method | Path | Lambda | Description |
|---|---|---|---|
| POST | /register | Register_Lambda | Register a participant name |
| DELETE | /register | Register_Lambda | Clear all names for a session |

CORS: Allow origin `*`, methods `POST, DELETE, OPTIONS`.

### WebSocket API (API Gateway WebSocket API)

| Route | Lambda | Description |
|---|---|---|
| $connect | Connect_Lambda | Store connection + sessionId |
| $disconnect | Connect_Lambda | Remove connection record |
| $default | Connect_Lambda | Handle `get-names` requests |

WebSocket URL format: `wss://<ws-api-id>.execute-api.us-east-1.amazonaws.com/<stage>?sessionId=<id>`

## Data Models

### Connections_Table (DynamoDB)

| Attribute | Type | Role |
|---|---|---|
| `connectionId` | String | Partition key |
| `sessionId` | String | GSI partition key (for broadcast queries) |
| `ttl` | Number | TTL attribute (Unix epoch, now + 24 h) |

GSI: `sessionId-index` on `sessionId` (for querying all connections in a session).

### Registrations_Table (DynamoDB)

| Attribute | Type | Role |
|---|---|---|
| `sessionId` | String | Partition key |
| `name` | String | Sort key |
| `ttl` | Number | TTL attribute (Unix epoch, now + 24 h) |

### Client-Side State (index.html)

```js
let names = [];          // current participant names from WebSocket
let currentAngle = 0;    // radians — cumulative wheel rotation
let isSpinning = false;  // guard flag
const sessionId = sessionStorage.getItem('sessionId') || crypto.randomUUID();
```

### Color Palette

```js
const COLORS = [
  "#2d6a4f", "#1e6091", "#52b788", "#74c69d",
  "#a7c957", "#386641", "#6a994e", "#457b9d"
];
```

Colors are assigned by `COLORS[index % COLORS.length]`.

### SAM Template Resources

| Logical ID | Type | Key Properties |
|---|---|---|
| `SpinningWheelBucket` | `AWS::S3::Bucket` | All public-access-block settings `true` |
| `SpinningWheelBucketPolicy` | `AWS::S3::BucketPolicy` | Grants `s3:GetObject` to CloudFront OAC only |
| `SpinningWheelOAC` | `AWS::CloudFront::OriginAccessControl` | `SigningBehavior: always`, `SigningProtocol: sigv4` |
| `SpinningWheelDistribution` | `AWS::CloudFront::Distribution` | `redirect-to-https`, `DefaultRootObject: index.html` |
| `RestApi` | `AWS::Serverless::HttpApi` | CORS enabled |
| `WebSocketApi` | `AWS::ApiGatewayV2::Api` | `ProtocolType: WEBSOCKET` |
| `RegisterFunction` | `AWS::Serverless::Function` | Node.js 20.x, handles POST + DELETE /register |
| `ConnectFunction` | `AWS::Serverless::Function` | Node.js 20.x, handles WS connect/disconnect/$default |
| `BroadcastFunction` | `AWS::Serverless::Function` | Node.js 20.x, invoked by Register + Connect lambdas |
| `ConnectionsTable` | `AWS::DynamoDB::Table` | TTL on `ttl` attribute, GSI on `sessionId` |
| `RegistrationsTable` | `AWS::DynamoDB::Table` | TTL on `ttl` attribute, partition key `sessionId`, sort key `name` |

SAM stack name: `spinning-wheel`
Region: `us-east-1`
AWS profile: `workshop`

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Property 1: Winner index is always in range
*For any* rotation angle and any positive integer N, `computeWinnerIndex(angle, N)` SHALL return an integer in `[0, N-1]`.
**Validates: Requirements 4.3**

Property 2: Spin_Button disabled during spin
*For any* spin invocation, the Spin_Button SHALL be in a disabled state for the entire duration of the animation and SHALL be re-enabled exactly once when the animation completes.
**Validates: Requirements 4.4, 4.5**

Property 3: Concurrent spin guard
*For any* sequence of Spin_Button clicks while a spin is in progress, only the first click SHALL trigger an animation; all subsequent clicks SHALL be ignored.
**Validates: Requirements 6.1**

Property 4: Winner display consistency
*For any* completed spin with a non-empty names array, the name displayed in the result area SHALL equal `names[winnerIndex]` where `winnerIndex` is the slot aligned with the Pointer.
**Validates: Requirements 5.1**

Property 5: All slots rendered
*For any* call to `drawWheel(names, angle)` with a non-empty names array, every name SHALL have exactly one arc segment drawn on the canvas.
**Validates: Requirements 2.1, 2.3, 2.4**

Property 6: S3 bucket blocks public access
*For any* deployed SAM stack, the S3 bucket's public access block configuration SHALL have all four block settings set to `true`, and the bucket policy SHALL not grant access to any principal other than the CloudFront OAC service principal.
**Validates: Requirements 12.2**

Property 7: Session isolation — registrations are scoped
*For any* two distinct sessionIds S1 and S2, names registered under S1 SHALL NOT appear in query results for S2.
**Validates: Requirements 11.2, 11.5**

Property 8: Session isolation — broadcasts are scoped
*For any* broadcast message for sessionId S1, the message SHALL be delivered only to WebSocket connections whose stored `sessionId` equals S1.
**Validates: Requirements 11.4, 11.5**

Property 9: Stale connection cleanup
*For any* broadcast attempt where a connection returns a 410 GoneException, the Broadcast_Lambda SHALL delete that connection record from the Connections_Table and the record SHALL NOT be present after the broadcast completes.
**Validates: Requirements 6.5**

Property 10: Registration round trip
*For any* valid `{ sessionId, name }` pair, after a successful `POST /register`, querying the Registrations_Table for that `sessionId` SHALL return a record containing that `name`.
**Validates: Requirements 8.3**

Property 11: Clear removes all registrations
*For any* sessionId with N registered names (N ≥ 0), after a successful `DELETE /register`, querying the Registrations_Table for that `sessionId` SHALL return zero records.
**Validates: Requirements 10.3**

Property 12: Winner notification reaches all connections
*For any* session with K active WebSocket connections, when a winner is broadcast, all K connections SHALL receive the winner message (excluding stale connections that return 410).
**Validates: Requirements 5.3**

Property 13: Wheel redraws on name-added
*For any* sequence of `name-added` WebSocket messages, after each message the Wheel SHALL contain exactly as many Slots as the total number of names received so far.
**Validates: Requirements 2.5, 9.2**

## Error Handling

| Condition | Handling |
|---|---|
| Canvas not supported | `<canvas>` fallback text shown by browser |
| Spin clicked while spinning | `isSpinning` guard silently ignores the click |
| Spin clicked with < 2 names | Show message; do not spin |
| WebSocket disconnected | Exponential backoff reconnect (1 s, 2 s, 4 s, max 30 s) |
| Duplicate name registration | Register_Lambda returns 409 Conflict |
| Stale WebSocket connection (410) | Broadcast_Lambda deletes record and continues |
| CloudFormation/SAM stack already exists | `sam deploy` performs a change-set update; no data loss |
| S3 upload failure | `aws s3 sync` exits non-zero; `deploy.sh` propagates error |
| DynamoDB write failure | Lambda returns 500; client shows error message |
| Missing `sessionId` in request | Lambda returns 400 Bad Request |

## Testing Strategy

### Unit Tests

Focus on pure logic functions exercisable without a DOM or AWS:

- `computeWinnerIndex` for known angles (angle = 0 → slot 0, angle = π → slot N/2).
- Edge case: angle exactly on a slot boundary.
- `easeOut` returns 0 at t=0 and 1 at t=1.
- Register_Lambda input validation (missing fields, name too long, empty name).
- Broadcast_Lambda stale connection deletion logic.

### Property-Based Tests

Use **fast-check** with a minimum of 100 iterations per property.

Each test is tagged with its design property for traceability.

| Tag | Property |
|---|---|
| `Feature: spinning-wheel, Property 1` | Winner index in range |
| `Feature: spinning-wheel, Property 3` | Concurrent spin guard |
| `Feature: spinning-wheel, Property 4` | Winner display consistency |
| `Feature: spinning-wheel, Property 5` | All slots rendered |
| `Feature: spinning-wheel, Property 6` | S3 bucket blocks public access |
| `Feature: spinning-wheel, Property 7` | Session isolation — registrations scoped |
| `Feature: spinning-wheel, Property 8` | Session isolation — broadcasts scoped |
| `Feature: spinning-wheel, Property 9` | Stale connection cleanup |
| `Feature: spinning-wheel, Property 10` | Registration round trip |
| `Feature: spinning-wheel, Property 11` | Clear removes all registrations |
| `Feature: spinning-wheel, Property 12` | Winner notification reaches all connections |
| `Feature: spinning-wheel, Property 13` | Wheel redraws on name-added |

Property tests for Lambda functions use mocked DynamoDB and ApiGatewayManagementApi clients (e.g., via `aws-sdk-client-mock`). Property tests for the wheel renderer use an `OffscreenCanvas` mock.

### Infrastructure Tests

The SAM template is validated with:
```bash
sam validate --template infra/template.yaml --profile workshop --region us-east-1
```

Property 6 is verified post-deployment by querying the bucket's public access block configuration:
```bash
aws s3api get-public-access-block --bucket <bucket-name> --profile workshop --region us-east-1
aws s3api get-bucket-policy --bucket <bucket-name> --profile workshop --region us-east-1
```
