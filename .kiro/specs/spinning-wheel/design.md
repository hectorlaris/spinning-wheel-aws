# Design Document: Spinning Wheel

## Overview

A single HTML file with inline CSS and JavaScript that renders a spinning prize wheel on a `<canvas>` element, themed for Earth Day (April 22). The page uses an earth-tone color palette (greens, blues), nature-inspired slot names, and a simple earthy background. A fixed arrow pointer sits to the right of the wheel. Clicking "Spin" picks a random winner, animates the wheel with easing, then displays the winner's name. No external dependencies.

The application is hosted on AWS: static files are stored in a private S3 bucket and delivered globally via a CloudFront distribution with HTTPS enforced. All infrastructure is defined as code (CloudFormation) and deployed using the `workshop` AWS profile in `us-east-1`.

## Architecture

Everything lives in one file: `index.html`.

```
index.html
├── <style>   — layout and minimal styling
├── <canvas>  — wheel drawing surface
├── <div>     — pointer (CSS triangle)
├── <button>  — Spin_Button
├── <p>       — result display area
└── <script>  — all application logic
```

The script is structured into three concerns:

1. **Data** — static array of dummy names and colors.
2. **Rendering** — `drawWheel(angle)` paints the canvas at a given rotation.
3. **Animation** — `spin()` computes a target angle, runs a `requestAnimationFrame` loop with ease-out, then resolves the winner.

### AWS Hosting Architecture

```
User (HTTPS)
    │
    ▼
CloudFront Distribution (us-east-1, HTTPS only)
    │  Origin Access Control (OAC)
    ▼
S3 Bucket (private, static files)
    ├── index.html
    └── wheel.js  (optional extracted script)
```

```mermaid
graph TD
    User["Browser (HTTPS)"] -->|HTTPS request| CF["CloudFront Distribution\n(us-east-1)"]
    CF -->|HTTP redirect| CF
    CF -->|OAC signed request| S3["S3 Bucket (private)\nindex.html, wheel.js"]
    S3 -->|Static file| CF
    CF -->|Response| User
```

Key design decisions:

- **Origin Access Control (OAC)** — replaces the legacy Origin Access Identity (OAI). The S3 bucket policy grants `s3:GetObject` only to the CloudFront service principal scoped to the specific distribution.
- **HTTP → HTTPS redirect** — CloudFront viewer protocol policy set to `redirect-to-https`.
- **No public S3 access** — `BlockPublicAcls`, `BlockPublicPolicy`, `IgnorePublicAcls`, and `RestrictPublicBuckets` are all `true` on the bucket.
- **CloudFormation stack** — all resources (`AWS::S3::Bucket`, `AWS::S3::BucketPolicy`, `AWS::CloudFront::Distribution`, `AWS::CloudFront::OriginAccessControl`) are declared in `infra/template.yaml`.
- **Deployment script** — `infra/deploy.sh` deploys/updates the stack then syncs files with `aws s3 sync --profile workshop`.

## Components and Interfaces

### Canvas Wheel Renderer

```
drawWheel(currentAngle: number) → void
```

- Clears the canvas.
- Divides 2π into `N` equal arcs (one per slot).
- For each slot: fills the arc with its color, strokes a border, then draws the label text rotated to the arc's midpoint.
- `currentAngle` is the cumulative rotation offset in radians.

### Spin Controller

```
spin() → void
```

- Guards against concurrent spins (`isSpinning` flag).
- Picks `winnerIndex` randomly.
- Computes `targetAngle` so that `winnerIndex` lands under the pointer (right side, 0 radians).
- Adds 5–8 full rotations for visual effect.
- Runs `requestAnimationFrame` loop applying an ease-out cubic function.
- On completion: calls `drawWheel`, shows winner name, re-enables button.

### Pointer

A pure-CSS right-pointing triangle `<div>` absolutely positioned to the right of the canvas center. No JavaScript involvement.

### Result Display

A `<p id="result">` element. Updated via `textContent` after the wheel stops.

## Data Models

The theme is Earth Day. Names are nature/environment-inspired and the color palette uses earth tones (greens, blues, browns).

```js
const NAMES = [
  "Forest", "Ocean", "River", "Meadow", "Terra", "Breeze",
  "Coral", "Willow"
];

const COLORS = [
  "#2d6a4f", // deep forest green
  "#1e6091", // ocean blue
  "#52b788", // leaf green
  "#74c69d", // mint
  "#a7c957", // lime
  "#386641", // dark green
  "#6a994e", // fern
  "#457b9d"  // sky blue
];

// Runtime state
let currentAngle = 0;   // radians — cumulative wheel rotation
let isSpinning = false;  // guard flag
```

Each slot `i` spans the arc from `currentAngle + i*(2π/N)` to `currentAngle + (i+1)*(2π/N)`.

The winning slot under the pointer (right side, angle 0) is determined by:

```js
// Normalize angle to [0, 2π)
const normalized = ((currentAngle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
const slotAngle = (2 * Math.PI) / N;
const winnerIndex = Math.floor((2 * Math.PI - normalized) / slotAngle) % N;
```

### Infrastructure Resources

| Resource | Type | Key Properties |
|---|---|---|
| `SpinningWheelBucket` | `AWS::S3::Bucket` | `BlockPublicAcls: true`, `BlockPublicPolicy: true`, `IgnorePublicAcls: true`, `RestrictPublicBuckets: true` |
| `SpinningWheelBucketPolicy` | `AWS::S3::BucketPolicy` | Grants `s3:GetObject` to CloudFront OAC principal only |
| `SpinningWheelOAC` | `AWS::CloudFront::OriginAccessControl` | `SigningBehavior: always`, `SigningProtocol: sigv4` |
| `SpinningWheelDistribution` | `AWS::CloudFront::Distribution` | `ViewerProtocolPolicy: redirect-to-https`, `DefaultRootObject: index.html` |

CloudFormation stack name: `spinning-wheel`
Region: `us-east-1`
AWS profile: `workshop`

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Property 1: Winner index is always in range
*For any* rotation angle, the computed `winnerIndex` SHALL be an integer in `[0, N-1]`.
**Validates: Requirements 4.3**

Property 2: Spin_Button disabled during spin
*For any* spin invocation, the Spin_Button SHALL be in a disabled state for the entire duration of the animation and SHALL be re-enabled exactly once when the animation completes.
**Validates: Requirements 4.4, 4.5**

Property 3: Concurrent spin guard
*For any* sequence of Spin_Button clicks while a spin is in progress, only the first click SHALL trigger an animation; all subsequent clicks SHALL be ignored.
**Validates: Requirements 6.1**

Property 4: Winner display consistency
*For any* completed spin, the name displayed in the result area SHALL equal `NAMES[winnerIndex]` where `winnerIndex` is the slot aligned with the Pointer.
**Validates: Requirements 5.1**

Property 5: All slots rendered
*For any* call to `drawWheel`, every slot in `NAMES` SHALL have exactly one arc segment drawn on the canvas.
**Validates: Requirements 2.2, 2.3**

Property 6: S3 bucket blocks public access
*For any* deployed CloudFormation stack, the S3 bucket's public access block configuration SHALL have all four block settings (`BlockPublicAcls`, `BlockPublicPolicy`, `IgnorePublicAcls`, `RestrictPublicBuckets`) set to `true`, and the bucket policy SHALL not grant access to any principal other than the CloudFront OAC service principal.
**Validates: Requirements 7.2**

## Error Handling

| Condition | Handling |
|---|---|
| Canvas not supported | `<canvas>` fallback text shown by browser |
| Spin clicked while spinning | `isSpinning` guard silently ignores the click |
| Zero names | Not possible — `NAMES` is a static constant with ≥ 6 entries |
| CloudFormation stack already exists | `aws cloudformation deploy` performs a change-set update; no data loss |
| S3 upload failure | `aws s3 sync` exits with a non-zero code; `deploy.sh` propagates the error and prints a message |
| CloudFront distribution not yet deployed | `deploy.sh` waits for the stack `CREATE_COMPLETE` / `UPDATE_COMPLETE` status before uploading files |

## Testing Strategy

### Unit Tests

Focus on the pure logic functions that can be exercised without a DOM:

- `winnerIndex` calculation for known angles (e.g., angle = 0 → slot 0, angle = π → slot N/2).
- Edge case: angle exactly on a slot boundary.
- `easeOut` function returns 0 at t=0 and 1 at t=1.

### Property-Based Tests

Use a property-based testing library (e.g., **fast-check** for JavaScript) with a minimum of 100 iterations per property.

Each test is tagged with its design property for traceability.

| Tag | Property |
|---|---|
| `Feature: spinning-wheel, Property 1` | Winner index in range |
| `Feature: spinning-wheel, Property 3` | Concurrent spin guard |
| `Feature: spinning-wheel, Property 4` | Winner display consistency |
| `Feature: spinning-wheel, Property 5` | All slots rendered |
| `Feature: spinning-wheel, Property 6` | S3 bucket blocks public access |

Property tests run against the extracted pure functions (`computeWinnerIndex`, `drawWheel` via an OffscreenCanvas mock) so no real browser animation loop is needed.

### Infrastructure Tests

The CloudFormation template is validated with `aws cloudformation validate-template --profile workshop` before deployment. Property 6 is verified post-deployment by querying the bucket's public access block configuration and bucket policy via the AWS CLI:

```bash
aws s3api get-public-access-block --bucket <bucket-name> --profile workshop
aws s3api get-bucket-policy --bucket <bucket-name> --profile workshop
```
