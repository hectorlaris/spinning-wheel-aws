# Implementation Plan: Spinning Wheel

## Overview

Implement a real-time, session-isolated spinning wheel for live events. Work is broken into: project scaffolding, frontend (presenter page + registration page), backend Lambda functions, AWS SAM infrastructure, and a deployment script. Property-based tests (fast-check) and unit tests are sub-tasks placed close to the code they validate.

## Tasks

- [ ] 1. Project scaffolding and testing setup
  - Create directory structure: `frontend/`, `backend/register/`, `backend/connect/`, `backend/broadcast/`, `infra/`
  - Add `package.json` with dev dependencies: `fast-check`, `jest`, `aws-sdk-client-mock`, `jest-environment-jsdom`
  - Configure Jest with two projects: `node` environment for Lambda tests, `jsdom` environment for frontend tests
  - _Requirements: 12.1_

- [~] 2. Core wheel renderer (`frontend/wheel.js`)
  - [~] 2.1 Implement `drawWheel(names, currentAngle, canvas)`
    - Divide 2π into N equal arcs; fill each with a color from the earth-tone `COLORS` palette
    - Draw each participant name centered and rotated within its arc
    - When `names` is empty, draw a placeholder circle with instructional text
    - _Requirements: 2.1, 2.2, 2.3, 2.4_
  - [ ]* 2.2 Write property test for `drawWheel` — Property 5: All slots rendered
    - **Property 5: All slots rendered**
    - *For any* non-empty names array, `drawWheel` SHALL produce exactly one arc segment per name
    - **Validates: Requirements 2.1, 2.3, 2.4**
    - Tag: `Feature: spinning-wheel, Property 5`

- [~] 3. Winner index computation and easing (`frontend/wheel.js`)
  - [~] 3.1 Implement `computeWinnerIndex(angle, n)`
    - Pure function: normalize angle, divide by slot arc, return 0-based index in `[0, n-1]`
    - _Requirements: 4.3_
  - [~] 3.2 Implement `easeOut(t)` cubic ease function
    - Returns 0 at t=0 and 1 at t=1
    - Used by the spin animation loop
    - _Requirements: 4.2_
  - [ ]* 3.3 Write property test for `computeWinnerIndex` — Property 1: Winner index in range
    - **Property 1: Winner index is always in range**
    - *For any* rotation angle and positive integer N, result SHALL be in `[0, N-1]`
    - **Validates: Requirements 4.3**
    - Tag: `Feature: spinning-wheel, Property 1`
  - [ ]* 3.4 Write unit tests for `computeWinnerIndex` and `easeOut`
    - `computeWinnerIndex`: angle = 0 → slot 0; angle = π → slot N/2; angle exactly on a slot boundary
    - `easeOut`: t=0 → 0; t=1 → 1
    - _Requirements: 4.2, 4.3_

- [~] 4. Spin controller (`frontend/spin.js`)
  - [~] 4.1 Implement `spin(names, onComplete)` with `requestAnimationFrame` cubic ease-out loop
    - Guard: `isSpinning` flag; fewer than 2 names → show message and return without spinning
    - Pick `winnerIndex` via `Math.random()` before animation starts
    - Compute `targetAngle` (5–8 full rotations + alignment offset for the chosen winner slot)
    - Disable Spin_Button and Clear_Button during animation; re-enable both on completion
    - Call `onComplete(winnerIndex)` when animation ends
    - _Requirements: 4.2, 4.3, 4.4, 4.5, 4.6, 6.1_
  - [ ]* 4.2 Write property test for spin guard — Property 3: Concurrent spin guard
    - **Property 3: Concurrent spin guard**
    - *For any* sequence of clicks while a spin is in progress, only the first SHALL trigger animation; all subsequent SHALL be ignored
    - **Validates: Requirements 6.1**
    - Tag: `Feature: spinning-wheel, Property 3`
  - [ ]* 4.3 Write property test for button state — Property 2: Spin_Button disabled during spin
    - **Property 2: Spin_Button disabled during spin**
    - *For any* spin invocation, Spin_Button SHALL be disabled throughout and re-enabled exactly once on completion
    - **Validates: Requirements 4.4, 4.5**
    - Tag: `Feature: spinning-wheel, Property 2`

- [~] 5. Checkpoint — core frontend logic
  - Ensure all wheel renderer and spin controller tests pass before proceeding.

- [~] 6. Presenter page (`frontend/index.html`)
  - [~] 6.1 Build the single-file HTML page with inline CSS and JS
    - `<canvas>` element for the wheel; Pointer element fixed adjacent to the wheel
    - Spin_Button labeled "Spin" and Clear_Button labeled "Clear"
    - Result area below the wheel (empty/placeholder until first spin)
    - QR code container; canvas fallback message for unsupported browsers
    - _Requirements: 1.1, 1.2, 3.1, 3.2, 4.1, 5.2, 10.1_
  - [~] 6.2 Implement session management and QR code generation
    - Generate or retrieve `sessionId` UUID from `sessionStorage` on page load
    - Load `qrcode` library from CDN; generate QR_Code (≥ 200×200 px) encoding `register.html?sessionId=<id>`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 11.1_
  - [~] 6.3 Implement WebSocket connection and message handling
    - Connect to WebSocket API with `?sessionId=<id>`; send `get-names` on open to receive current name list
    - Handle `name-added`: push name to array, redraw wheel
    - Handle `names-cleared`: clear names array, reset result area, redraw wheel
    - Handle `winner`: display winner name in result area
    - Reconnect with exponential backoff (1 s, 2 s, 4 s, max 30 s) on disconnect
    - _Requirements: 6.3, 9.1, 9.2, 9.3_
  - [~] 6.4 Wire Spin_Button, Clear_Button, and winner broadcast
    - Spin_Button click → call `spin(names, onComplete)`; `onComplete` displays winner name and sends winner message via WebSocket
    - Clear_Button click → `DELETE /register` with `sessionId`; disable Clear_Button while wheel is spinning
    - _Requirements: 4.1, 4.2, 5.1, 5.3, 10.1, 10.2, 10.4, 10.5_
  - [ ]* 6.5 Write property test for winner display — Property 4: Winner display consistency
    - **Property 4: Winner display consistency**
    - *For any* completed spin with a non-empty names array, the displayed winner name SHALL equal `names[winnerIndex]` where `winnerIndex` is the slot aligned with the Pointer
    - **Validates: Requirements 5.1**
    - Tag: `Feature: spinning-wheel, Property 4`
  - [ ]* 6.6 Write property test for wheel redraws — Property 13: Wheel redraws on name-added
    - **Property 13: Wheel redraws on name-added**
    - *For any* sequence of `name-added` WebSocket messages, after each message the wheel SHALL contain exactly as many slots as the total number of names received so far
    - **Validates: Requirements 2.5, 9.2**
    - Tag: `Feature: spinning-wheel, Property 13`

- [~] 7. Registration page (`frontend/register.html`)
  - [~] 7.1 Build the mobile-friendly single-file HTML page
    - Read `sessionId` from URL query string
    - Name input field and submit button; responsive layout (min 320 px width)
    - On submit: `POST /register` with `{ sessionId, name }`
    - On success: display confirmation message; connect to WebSocket API with `sessionId`
    - On `winner` message: show celebration animation if winner matches own name; otherwise display winner name
    - _Requirements: 5.4, 5.5, 8.1, 8.2, 8.4, 8.5_

- [~] 8. Checkpoint — frontend complete
  - Ensure all frontend tests pass and both HTML pages render correctly before proceeding.

- [~] 9. Register_Lambda (`backend/register/index.js`)
  - [~] 9.1 Implement `POST /register` handler
    - Validate `sessionId` and `name` (non-empty, ≤ 64 chars); return 400 on invalid input
    - Write to Registrations_Table with TTL = now + 24 h; return 409 on duplicate name
    - Invoke Broadcast_Lambda with `{ type: "name-added", sessionId, name }`; return 201
    - _Requirements: 6.4, 8.2, 8.3, 11.2_
  - [~] 9.2 Implement `DELETE /register` handler
    - Delete all items for `sessionId` from Registrations_Table
    - Invoke Broadcast_Lambda with `{ type: "names-cleared", sessionId }`; return 204
    - _Requirements: 10.2, 10.3, 11.2_
  - [ ]* 9.3 Write unit tests for Register_Lambda input validation
    - Missing `sessionId` → 400; missing `name` → 400; empty name → 400; name > 64 chars → 400
    - Duplicate name → 409
    - _Requirements: 6.4, 8.2_
  - [ ]* 9.4 Write property test for registration round trip — Property 10
    - **Property 10: Registration round trip**
    - *For any* valid `{ sessionId, name }`, after `POST /register` succeeds, querying Registrations_Table SHALL return a record containing that name
    - **Validates: Requirements 8.3**
    - Tag: `Feature: spinning-wheel, Property 10`
  - [ ]* 9.5 Write property test for clear — Property 11: Clear removes all registrations
    - **Property 11: Clear removes all registrations**
    - *For any* sessionId with N ≥ 0 registered names, after `DELETE /register`, querying Registrations_Table SHALL return zero records
    - **Validates: Requirements 10.3**
    - Tag: `Feature: spinning-wheel, Property 11`

- [~] 10. Connect_Lambda (`backend/connect/index.js`)
  - [~] 10.1 Implement `$connect` route
    - Read `sessionId` from query string; store `{ connectionId, sessionId, ttl }` in Connections_Table (TTL = now + 24 h); return 200
    - _Requirements: 11.3_
  - [~] 10.2 Implement `$disconnect` route
    - Delete connection record from Connections_Table by `connectionId`; return 200
    - _Requirements: 11.3_
  - [~] 10.3 Implement `$default` route — `get-names` handler
    - If message type is `get-names`, query Registrations_Table for the session and send the name list back to the requesting connection only
    - _Requirements: 9.3_

- [~] 11. Broadcast_Lambda (`backend/broadcast/index.js`)
  - [~] 11.1 Implement broadcast logic
    - Query Connections_Table GSI (`sessionId-index`) for all connections with the given `sessionId`
    - For each connection, call `ApiGatewayManagementApi.postToConnection`
    - On 410 GoneException: delete the stale connection record from Connections_Table and continue to remaining connections
    - _Requirements: 5.3, 6.5, 11.4_
  - [ ]* 11.2 Write property test for session isolation — broadcasts — Property 8
    - **Property 8: Session isolation — broadcasts are scoped**
    - *For any* broadcast for sessionId S1, the message SHALL be delivered only to connections whose stored `sessionId` equals S1
    - **Validates: Requirements 11.4, 11.5**
    - Tag: `Feature: spinning-wheel, Property 8`
  - [ ]* 11.3 Write property test for stale connection cleanup — Property 9
    - **Property 9: Stale connection cleanup**
    - *For any* broadcast where a connection returns 410, Broadcast_Lambda SHALL delete that record; it SHALL NOT be present in Connections_Table after the broadcast completes
    - **Validates: Requirements 6.5**
    - Tag: `Feature: spinning-wheel, Property 9`
  - [ ]* 11.4 Write property test for winner notification — Property 12
    - **Property 12: Winner notification reaches all connections**
    - *For any* session with K active connections, all K SHALL receive the winner message (excluding stale 410 connections)
    - **Validates: Requirements 5.3**
    - Tag: `Feature: spinning-wheel, Property 12`

- [~] 12. Session isolation tests
  - [ ]* 12.1 Write property test for registration scoping — Property 7
    - **Property 7: Session isolation — registrations are scoped**
    - *For any* two distinct sessionIds S1 and S2, names registered under S1 SHALL NOT appear in query results for S2
    - **Validates: Requirements 11.2, 11.5**
    - Tag: `Feature: spinning-wheel, Property 7`

- [~] 13. Checkpoint — backend complete
  - Ensure all Lambda unit and property tests pass before proceeding.

- [~] 14. SAM template (`infra/template.yaml`)
  - [~] 14.1 Define S3 bucket and CloudFront distribution
    - `SpinningWheelBucket`: all four public-access-block settings `true`
    - `SpinningWheelOAC`: `SigningBehavior: always`, `SigningProtocol: sigv4`
    - `SpinningWheelBucketPolicy`: grants `s3:GetObject` to CloudFront OAC principal only
    - `SpinningWheelDistribution`: `redirect-to-https`, `DefaultRootObject: index.html`
    - _Requirements: 12.1, 12.2, 12.3_
  - [~] 14.2 Define DynamoDB tables
    - `ConnectionsTable`: partition key `connectionId`, TTL on `ttl`, GSI `sessionId-index` on `sessionId`
    - `RegistrationsTable`: partition key `sessionId`, sort key `name`, TTL on `ttl`
    - _Requirements: 12.1, 12.4_
  - [~] 14.3 Define REST API and Register_Lambda
    - `RestApi`: `AWS::Serverless::HttpApi` with CORS (origin `*`, methods `POST DELETE OPTIONS`)
    - `RegisterFunction`: Node.js 20.x; routes `POST /register` and `DELETE /register`; IAM permissions for Registrations_Table reads/writes and Broadcast_Lambda invoke
    - _Requirements: 12.1_
  - [~] 14.4 Define WebSocket API, Connect_Lambda, and Broadcast_Lambda
    - `WebSocketApi`: `AWS::ApiGatewayV2::Api`, `ProtocolType: WEBSOCKET`
    - `ConnectFunction`: Node.js 20.x; routes `$connect`, `$disconnect`, `$default`; IAM permissions for Connections_Table and Registrations_Table
    - `BroadcastFunction`: Node.js 20.x; IAM permissions for Connections_Table reads/writes and `execute-api:ManageConnections`
    - _Requirements: 12.1_
  - [ ]* 14.5 Validate SAM template
    - Run `sam validate --template infra/template.yaml --profile workshop --region us-east-1`
    - _Requirements: 12.1_
  - [ ]* 14.6 Write property test for S3 public access block — Property 6
    - **Property 6: S3 bucket blocks public access**
    - *For any* deployed SAM stack, all four public-access-block settings SHALL be `true`; bucket policy SHALL grant access only to the CloudFront OAC principal
    - **Validates: Requirements 12.2**
    - Tag: `Feature: spinning-wheel, Property 6`
    - Verify post-deployment with `aws s3api get-public-access-block` and `aws s3api get-bucket-policy` using `--profile workshop --region us-east-1`

- [~] 15. Deployment script (`infra/deploy.sh`)
  - Implement shell script that runs `sam build` then `sam deploy --stack-name spinning-wheel --region us-east-1 --profile workshop --capabilities CAPABILITY_IAM`
  - After successful deploy, retrieve the bucket name from stack outputs and run `aws s3 sync frontend/ s3://<bucket-name> --profile workshop --region us-east-1`
  - Propagate non-zero exit codes; all AWS CLI and SAM CLI commands MUST use `--profile workshop` and `--region us-east-1`
  - _Requirements: 12.5, 12.6, 12.7_

- [~] 16. Final checkpoint — Ensure all tests pass
  - Run the full test suite; ensure all unit and property tests pass.
  - Validate the SAM template.
  - Ask the user if any questions arise before considering the implementation complete.

## Notes

- Sub-tasks marked with `*` are optional and can be skipped for a faster MVP.
- Each task references specific requirements for traceability.
- Property tests use **fast-check** with a minimum of 100 iterations per property.
- Lambda property tests mock DynamoDB and ApiGatewayManagementApi via `aws-sdk-client-mock`.
- Wheel renderer property tests use an `OffscreenCanvas` mock.
- All AWS CLI and SAM CLI commands must use `--profile workshop` and `--region us-east-1`.
