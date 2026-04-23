# Implementation Plan: Spinning Wheel

## Overview

Implement a single `index.html` file containing all HTML structure, Earth Day-themed CSS styling, and vanilla JavaScript logic for the spinning wheel. Tasks are ordered so each step produces runnable, integrated output.

## Tasks

- [x] 1. Create the HTML skeleton and page layout
  - Create `index.html` with `<!DOCTYPE html>`, `<head>`, and `<body>`.
  - Add a `<canvas id="wheel">` element with a `<p>` fallback message for unsupported browsers.
  - Add a pointer `<div id="pointer">` adjacent to the canvas.
  - Add a `<button id="spinBtn">Spin</button>` below the canvas.
  - Add a `<p id="result">` element for the winner display (empty initially).
  - _Requirements: 1.1, 2.1, 3.1, 4.1, 5.2, 6.2_

- [x] 2. Add Earth Day CSS styling
  - Add `<style>` block with an earthy background color (dark green or soil tone) for `body`.
  - Center the wheel, pointer, button, and result vertically and horizontally.
  - Style `#pointer` as a CSS right-pointing triangle using `border` trick, colored in a contrasting earth tone.
  - Style `#spinBtn` with earth-tone colors and a hover state.
  - Style `#result` with readable font and earth-tone text color.
  - _Requirements: 1.1, 3.1, 4.1_

- [x] 3. Implement wheel data and `drawWheel` function
  - Add `<script>` block with the `NAMES` array (Forest, Ocean, River, Meadow, Terra, Breeze, Coral, Willow) and `COLORS` array (earth-tone hex values from design).
  - Implement `computeWinnerIndex(angle, n)` as a pure exported function that returns the slot index under the pointer for a given cumulative angle.
  - Implement `drawWheel(angle)` that clears the canvas, draws N equal arc segments with fill colors and centered text labels at the given rotation offset.
  - Call `drawWheel(0)` on page load to render the initial wheel.
  - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 3.1 Write property test for `computeWinnerIndex` — winner index always in range
    - **Property 1: Winner index is always in range**
    - For any float angle, `computeWinnerIndex(angle, N)` must return an integer in `[0, N-1]`.
    - Use fast-check: `fc.float()` as input, assert `result >= 0 && result < N && Number.isInteger(result)`.
    - **Validates: Requirements 4.3**

  - [x] 3.2 Write unit tests for `computeWinnerIndex` boundary cases
    - Test angle = 0 → slot 0.
    - Test angle exactly on a slot boundary.
    - Test angle = 2π → equivalent to 0.
    - _Requirements: 3.3, 4.3_

- [x] 4. Implement the `spin` function and animation loop
  - Add `isSpinning` flag and `currentAngle` state variable.
  - Implement `spin()`: guard with `isSpinning`, pick `winnerIndex` via `Math.random()`, compute `targetAngle` (5–8 full rotations + alignment offset), disable `#spinBtn`, run `requestAnimationFrame` loop with cubic ease-out, on completion call `drawWheel`, set `#result.textContent` to `NAMES[winnerIndex]`, re-enable `#spinBtn`.
  - Attach `spin` to `#spinBtn` click event.
  - _Requirements: 4.2, 4.3, 4.4, 4.5, 5.1_

  - [x] 4.1 Write property test for concurrent spin guard
    - **Property 3: Concurrent spin guard**
    - Simulate calling `spin()` multiple times in rapid succession; assert `isSpinning` is set to `true` after the first call and that only one animation frame loop is active.
    - **Validates: Requirements 6.1**

  - [x] 4.2 Write property test for winner display consistency
    - **Property 4: Winner display consistency**
    - For any `winnerIndex` in `[0, N-1]`, after the animation completes, `#result.textContent` must equal `NAMES[winnerIndex]`.
    - Use fast-check: `fc.integer({ min: 0, max: N-1 })` as input.
    - **Validates: Requirements 5.1**

- [x] 5. Checkpoint — verify integrated behavior
  - Ensure all tests pass, ask the user if questions arise.
  - Open `index.html` in a browser and confirm: wheel renders on load, pointer is visible and stationary, Spin button triggers rotation, winner name appears after wheel stops, button is disabled during spin and re-enabled after.

- [x] 6. Wire pointer alignment and final polish
  - Verify the CSS pointer triangle is positioned so its tip aligns with the right edge of the canvas (0-radian position).
  - Add an "Earth Day 🌍" heading above the wheel.
  - Ensure `#result` shows nothing on initial load (empty string).
  - _Requirements: 3.2, 3.3, 5.2_

  - [x] 6.1 Write property test for all slots rendered
    - **Property 5: All slots rendered**
    - For any rotation angle, `drawWheel(angle)` must invoke the canvas arc drawing path exactly N times (one per slot).
    - Mock `CanvasRenderingContext2D` and count `arc()` calls.
    - **Validates: Requirements 2.2, 2.3**

- [x] 7. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Create CloudFormation template for AWS infrastructure
  - Create `infra/template.yaml` with the following resources:
    - `AWS::S3::Bucket` (`SpinningWheelBucket`) with all four public-access-block settings set to `true` and versioning disabled.
    - `AWS::CloudFront::OriginAccessControl` (`SpinningWheelOAC`) with `SigningBehavior: always` and `SigningProtocol: sigv4`.
    - `AWS::S3::BucketPolicy` (`SpinningWheelBucketPolicy`) granting `s3:GetObject` exclusively to the CloudFront service principal (`cloudfront.amazonaws.com`) scoped to the distribution ARN via a `StringEquals` condition on `AWS:SourceArn`.
    - `AWS::CloudFront::Distribution` (`SpinningWheelDistribution`) with `DefaultRootObject: index.html`, `ViewerProtocolPolicy: redirect-to-https`, and the S3 bucket as the origin using the OAC.
  - Add a `Outputs` section exporting `BucketName` and `DistributionDomainName`.
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [x] 8.1 Validate the CloudFormation template
    - Run `aws cloudformation validate-template --template-body file://infra/template.yaml --profile workshop --region us-east-1` and confirm it returns no errors.
    - _Requirements: 7.5_

- [x] 9. Create deployment script
  - Create `infra/deploy.sh` (executable) that:
    1. Runs `aws cloudformation deploy --template-file infra/template.yaml --stack-name spinning-wheel --capabilities CAPABILITY_IAM --profile workshop --region us-east-1`.
    2. Waits for the stack to reach `CREATE_COMPLETE` or `UPDATE_COMPLETE` before continuing (the `deploy` command blocks until complete).
    3. Retrieves the bucket name from the stack output: `aws cloudformation describe-stacks --stack-name spinning-wheel --query "Stacks[0].Outputs[?OutputKey=='BucketName'].OutputValue" --output text --profile workshop --region us-east-1`.
    4. Uploads static files: `aws s3 sync . s3://<bucket-name> --exclude "*" --include "index.html" --delete --profile workshop`.
    5. Prints the CloudFront domain name from the stack output on success.
  - _Requirements: 7.5, 7.6_

  - [x] 9.1 Verify script is executable and has correct shebang
    - Confirm `infra/deploy.sh` starts with `#!/usr/bin/env bash` and has execute permission (`chmod +x infra/deploy.sh`).
    - _Requirements: 7.5_

- [x] 10. Final checkpoint — infrastructure ready
  - Ensure all tests pass, ask the user if questions arise.
  - Confirm `infra/template.yaml` passes `validate-template` and `infra/deploy.sh` is present and executable.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP.
- `computeWinnerIndex` must be a standalone pure function (not a closure) so it can be imported in tests without a DOM.
- Property tests use **fast-check**; run with `npx fast-check` or via a test runner like Vitest with `--run`.
- All AWS CLI commands use `--profile workshop` and `--region us-east-1`.
- All code, comments, and identifiers must be in English per project language standards.
