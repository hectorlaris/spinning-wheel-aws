# Requirements Document

## Introduction

A lean, single-page web application featuring a spinning wheel built with plain HTML, CSS, and vanilla JavaScript, themed for Earth Day (April 22). The wheel is pre-populated with nature-inspired dummy names and uses an earth-tone color palette. A user triggers a spin by pressing a button, and a fixed arrow pointer indicates the winning slot once the wheel comes to rest.

## Glossary

- **Wheel**: The circular, segmented graphic element that rotates on screen.
- **Slot**: A single colored segment of the Wheel, labeled with a participant name.
- **Pointer**: A fixed arrow element positioned outside the Wheel that indicates the winning Slot when the Wheel stops.
- **Spin_Button**: The HTML button element that initiates a spin.
- **Winner**: The participant whose Slot is aligned with the Pointer after the Wheel stops.
- **Page**: The single HTML document that contains all application elements.
- **S3_Bucket**: The Amazon S3 bucket that stores and serves the static application files.
- **CloudFront_Distribution**: The Amazon CloudFront distribution that sits in front of the S3_Bucket, enforces HTTPS, and delivers content to end users.
- **Infrastructure**: The set of AWS resources (S3_Bucket, CloudFront_Distribution, Origin Access Control) defined as code and deployed via CloudFormation or AWS CLI scripts.
- **Deployment_Script**: The shell script or Makefile target that packages and uploads static files to the S3_Bucket and, if needed, invalidates the CloudFront cache.

## Requirements

### Requirement 1: Page Structure

**User Story:** As a user, I want a self-contained web page, so that I can open it in any browser without installing dependencies.

#### Acceptance Criteria

1. THE Page SHALL be implemented as a single HTML file containing all HTML, CSS, and JavaScript inline or in the same file.
2. THE Page SHALL load and function correctly in modern browsers without any external libraries or frameworks.

---

### Requirement 2: Wheel Rendering

**User Story:** As a user, I want to see a spinning wheel with named slots, so that I can visually identify participants.

#### Acceptance Criteria

1. THE Wheel SHALL be rendered as a circle divided into equal Slots using an HTML canvas element.
2. THE Wheel SHALL contain at least 6 Slots, each auto-populated with a distinct nature/environment-inspired dummy name reflecting an Earth Day theme.
3. WHEN the Wheel is rendered, THE Page SHALL display each Slot with a distinct earth-tone background color (greens, blues, natural tones) to visually differentiate segments and reinforce the Earth Day theme.
4. WHEN the Wheel is rendered, THE Page SHALL display each participant name centered within its Slot.

---

### Requirement 3: Pointer

**User Story:** As a user, I want a visible pointer, so that I can clearly identify the winning slot after the wheel stops.

#### Acceptance Criteria

1. THE Page SHALL display a Pointer fixed in position adjacent to the Wheel.
2. WHILE the Wheel is spinning, THE Pointer SHALL remain stationary.
3. WHEN the Wheel stops, THE Pointer SHALL be aligned with exactly one Slot, identifying the Winner.

---

### Requirement 4: Spin Interaction

**User Story:** As a user, I want to spin the wheel by pressing a button, so that a winner is selected at random.

#### Acceptance Criteria

1. THE Page SHALL display a Spin_Button labeled "Spin".
2. WHEN the user clicks the Spin_Button, THE Wheel SHALL begin rotating with a smooth deceleration animation.
3. WHEN the user clicks the Spin_Button, THE Page SHALL select a winning Slot at random before the animation begins.
4. WHILE the Wheel is spinning, THE Spin_Button SHALL be disabled to prevent concurrent spins.
5. WHEN the Wheel stops spinning, THE Spin_Button SHALL be re-enabled.

---

### Requirement 5: Winner Display

**User Story:** As a user, I want to see who won after the wheel stops, so that the result is clearly communicated.

#### Acceptance Criteria

1. WHEN the Wheel stops spinning, THE Page SHALL display the Winner's name in a visible result area below the Wheel.
2. IF no spin has occurred yet, THEN THE Page SHALL display an empty or placeholder result area.

---

### Requirement 6: Error Handling

**User Story:** As a developer, I want the application to handle unexpected states gracefully, so that the page remains functional.

#### Acceptance Criteria

1. IF the Wheel is already spinning WHEN the Spin_Button is clicked, THEN THE Page SHALL ignore the click and take no action.
2. IF the canvas element is not supported by the browser, THEN THE Page SHALL display a fallback message informing the user.

---

### Requirement 7: AWS Static Hosting

**User Story:** As an operator, I want the spinning wheel application hosted on AWS with HTTPS, so that users can access it securely from any browser without managing a web server.

#### Acceptance Criteria

1. THE Infrastructure SHALL store all static files (index.html, wheel.js) in an Amazon S3 bucket configured for static website hosting.
2. THE S3_Bucket SHALL NOT be publicly accessible directly; all access SHALL be routed exclusively through the CloudFront_Distribution using Origin Access Control.
3. THE Infrastructure SHALL provision a CloudFront_Distribution in front of the S3_Bucket to serve content over HTTPS.
4. WHEN a client sends an HTTP request to the CloudFront_Distribution, THE CloudFront_Distribution SHALL redirect the request to HTTPS.
5. THE Infrastructure SHALL be defined as code using AWS CloudFormation or AWS CLI scripts, deployable with the `workshop` AWS profile in the `us-east-1` region.
6. WHEN the infrastructure stack is deployed, THE Deployment_Script SHALL upload the static files to the S3_Bucket automatically.
7. IF the S3_Bucket or CloudFront_Distribution already exists WHEN the stack is deployed, THEN THE Infrastructure SHALL update the existing resources without data loss.
