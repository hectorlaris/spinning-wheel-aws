# Requirements Document

## Introduction

A real-time, session-isolated spinning wheel web application for live events. A presenter opens the wheel page, which displays a QR code participants scan to register their names. Names appear on the wheel in real time via WebSocket. The presenter spins the wheel; when it stops, the winner is broadcast to all participants — the winner sees a celebration on their phone, and all other attendees see who won. Multiple presenters can run concurrent, independent sessions. All infrastructure is defined in an AWS SAM template and deployed with the `workshop` profile in `us-east-1`.

## Glossary

- **Wheel**: The circular, segmented graphic element that rotates on screen.
- **Slot**: A single colored segment of the Wheel, labeled with a participant name.
- **Pointer**: A fixed arrow element positioned outside the Wheel that indicates the winning Slot when the Wheel stops.
- **Spin_Button**: The HTML button element that initiates a spin.
- **Clear_Button**: The HTML button element that removes all registered names and resets the Wheel.
- **Winner**: The participant whose Slot is aligned with the Pointer after the Wheel stops.
- **Page**: The presenter's single HTML document (`index.html`) that contains the Wheel, QR code, and controls.
- **Registration_Page**: The mobile-friendly HTML page (`register.html`) that participants open to submit their name.
- **Session**: A unique drawing instance identified by a `sessionId`. Each presenter creates one Session; participants join it via the QR code URL.
- **QR_Code**: A scannable image displayed on the Page that encodes the Registration_Page URL including the `sessionId`.
- **REST_API**: The Amazon API Gateway HTTP API exposing `POST /register` and `DELETE /register` endpoints.
- **WebSocket_API**: The Amazon API Gateway WebSocket API used for real-time bidirectional communication between the server and all connected clients.
- **Register_Lambda**: The AWS Lambda function that handles `POST /register` and `DELETE /register` requests.
- **Connect_Lambda**: The AWS Lambda function that handles WebSocket `$connect`, `$disconnect`, and `$default` route events.
- **Broadcast_Lambda**: The AWS Lambda function that sends messages to all WebSocket connections in a Session.
- **Connections_Table**: The Amazon DynamoDB table that stores active WebSocket connection records, keyed by `connectionId`, with a TTL attribute for automatic cleanup.
- **Registrations_Table**: The Amazon DynamoDB table that stores participant name registrations, keyed by `sessionId` + `name`, with a TTL attribute for automatic cleanup.
- **S3_Bucket**: The Amazon S3 bucket that stores and serves the static application files.
- **CloudFront_Distribution**: The Amazon CloudFront distribution that sits in front of the S3_Bucket, enforces HTTPS, and delivers content to end users.
- **SAM_Template**: The AWS Serverless Application Model template (`infra/template.yaml`) that defines all AWS resources.
- **Deployment_Script**: The shell script (`infra/deploy.sh`) that builds and deploys the SAM stack and uploads static files.

## Requirements

### Requirement 1: Page Structure

**User Story:** As a presenter, I want a self-contained web page, so that I can open it in any browser without installing dependencies.

#### Acceptance Criteria

1. THE Page SHALL be implemented as a single HTML file containing all HTML, CSS, and JavaScript inline or in the same file.
2. THE Page SHALL load and function correctly in modern browsers without any external libraries or frameworks (except QR code generation via a CDN-hosted library).

---

### Requirement 2: Wheel Rendering

**User Story:** As a presenter, I want to see a spinning wheel with participant names, so that I can visually identify who is in the draw.

#### Acceptance Criteria

1. THE Wheel SHALL be rendered as a circle divided into equal Slots using an HTML canvas element.
2. WHEN the Wheel has no registered participants, THE Page SHALL display a placeholder state indicating that participants should scan the QR code.
3. WHEN the Wheel is rendered, THE Page SHALL display each Slot with a distinct earth-tone background color (greens, blues, natural tones) to visually differentiate segments and reinforce the Earth Day theme.
4. WHEN the Wheel is rendered, THE Page SHALL display each participant name centered within its Slot.
5. WHEN a new name is received via WebSocket, THE Page SHALL redraw the Wheel to include the new Slot without requiring a page reload.

---

### Requirement 3: Pointer

**User Story:** As a presenter, I want a visible pointer, so that I can clearly identify the winning slot after the wheel stops.

#### Acceptance Criteria

1. THE Page SHALL display a Pointer fixed in position adjacent to the Wheel.
2. WHILE the Wheel is spinning, THE Pointer SHALL remain stationary.
3. WHEN the Wheel stops, THE Pointer SHALL be aligned with exactly one Slot, identifying the Winner.

---

### Requirement 4: Spin Interaction

**User Story:** As a presenter, I want to spin the wheel by pressing a button, so that a winner is selected at random.

#### Acceptance Criteria

1. THE Page SHALL display a Spin_Button labeled "Spin".
2. WHEN the user clicks the Spin_Button, THE Wheel SHALL begin rotating with a smooth deceleration animation.
3. WHEN the user clicks the Spin_Button, THE Page SHALL select a winning Slot at random before the animation begins.
4. WHILE the Wheel is spinning, THE Spin_Button SHALL be disabled to prevent concurrent spins.
5. WHEN the Wheel stops spinning, THE Spin_Button SHALL be re-enabled.
6. IF the Wheel has fewer than 2 Slots WHEN the Spin_Button is clicked, THEN THE Page SHALL ignore the click and display a message prompting the presenter to wait for participants.

---

### Requirement 5: Winner Display and Notification

**User Story:** As a presenter and participant, I want to see who won after the wheel stops, so that the result is clearly communicated to everyone.

#### Acceptance Criteria

1. WHEN the Wheel stops spinning, THE Page SHALL display the Winner's name in a visible result area below the Wheel.
2. IF no spin has occurred yet, THEN THE Page SHALL display an empty or placeholder result area.
3. WHEN the Wheel stops spinning, THE Broadcast_Lambda SHALL send a winner notification message to all WebSocket connections in the Session.
4. WHEN a participant's Registration_Page receives a winner notification and the winner name matches the participant's submitted name, THE Registration_Page SHALL display a celebration animation.
5. WHEN a participant's Registration_Page receives a winner notification and the winner name does not match the participant's submitted name, THE Registration_Page SHALL display the winner's name.

---

### Requirement 6: Error Handling

**User Story:** As a developer, I want the application to handle unexpected states gracefully, so that the page remains functional.

#### Acceptance Criteria

1. IF the Wheel is already spinning WHEN the Spin_Button is clicked, THEN THE Page SHALL ignore the click and take no action.
2. IF the canvas element is not supported by the browser, THEN THE Page SHALL display a fallback message informing the user.
3. IF a WebSocket connection is lost, THEN THE Page SHALL attempt to reconnect automatically with exponential backoff.
4. IF the Register_Lambda receives a registration with a name that already exists in the Session, THEN THE Register_Lambda SHALL return a 409 Conflict response.
5. IF a WebSocket connection record is stale WHEN the Broadcast_Lambda attempts to send a message, THEN THE Broadcast_Lambda SHALL delete the stale connection record from the Connections_Table and continue broadcasting to remaining connections.

---

### Requirement 7: QR Code Display

**User Story:** As a presenter, I want a QR code displayed next to the wheel, so that participants can easily scan and navigate to the registration page.

#### Acceptance Criteria

1. THE Page SHALL display a QR_Code adjacent to the Wheel.
2. THE QR_Code SHALL encode the full URL of the Registration_Page including the `sessionId` query parameter.
3. WHEN the Page loads, THE Page SHALL generate the QR_Code using the current `sessionId`.
4. THE QR_Code SHALL be large enough to be scanned from a reasonable viewing distance (minimum 200×200 pixels).

---

### Requirement 8: Participant Registration

**User Story:** As a participant, I want to open a mobile-friendly page and enter my name, so that I can join the drawing.

#### Acceptance Criteria

1. THE Registration_Page SHALL be a mobile-friendly HTML page (`register.html`) with a name input field and a submit button.
2. WHEN a participant submits a name, THE Registration_Page SHALL send a `POST /register` request to the REST_API with the `sessionId` and `name`.
3. WHEN the `POST /register` request succeeds, THE Register_Lambda SHALL store the registration in the Registrations_Table and publish a `name-added` event to all WebSocket connections in the Session.
4. WHEN the `POST /register` request succeeds, THE Registration_Page SHALL display a confirmation message and connect to the WebSocket_API to receive winner notifications.
5. THE Registration_Page SHALL be responsive and usable on mobile screen sizes (minimum 320px width).

---

### Requirement 9: Real-Time Name Delivery

**User Story:** As a presenter, I want participant names to appear on the wheel in real time, so that I can see who has joined without refreshing the page.

#### Acceptance Criteria

1. WHEN a participant registers, THE WebSocket_API SHALL deliver a `name-added` message to all connected presenter clients in the same Session within 2 seconds.
2. WHEN the Page receives a `name-added` WebSocket message, THE Page SHALL add the new name to the Wheel and redraw it immediately.
3. WHEN the Page first connects to the WebSocket_API, THE Page SHALL receive the current list of registered names for the Session.

---

### Requirement 10: Clear Button

**User Story:** As a presenter, I want a Clear button to reset all names, so that I can start a new drawing without refreshing the page.

#### Acceptance Criteria

1. THE Page SHALL display a Clear_Button labeled "Clear".
2. WHEN the presenter clicks the Clear_Button, THE Page SHALL send a `DELETE /register` request to the REST_API with the `sessionId`.
3. WHEN the `DELETE /register` request succeeds, THE Register_Lambda SHALL delete all registrations for the Session from the Registrations_Table and publish a `names-cleared` event to all WebSocket connections in the Session.
4. WHEN the Page receives a `names-cleared` WebSocket message, THE Page SHALL clear all Slots from the Wheel and reset the result area.
5. WHILE the Wheel is spinning, THE Clear_Button SHALL be disabled.

---

### Requirement 11: Session Isolation

**User Story:** As a presenter, I want my session to be independent of other presenters' sessions, so that concurrent drawings do not interfere with each other.

#### Acceptance Criteria

1. WHEN the Page loads, THE Page SHALL generate or retrieve a unique `sessionId` (UUID) and store it in the browser's `sessionStorage`.
2. THE Register_Lambda SHALL scope all Registrations_Table reads and writes to the `sessionId` provided in the request.
3. THE Connect_Lambda SHALL store the `sessionId` alongside the `connectionId` in the Connections_Table.
4. THE Broadcast_Lambda SHALL send messages only to WebSocket connections that share the same `sessionId`.
5. WHEN two Sessions are active simultaneously, actions in one Session SHALL NOT affect the Wheel, registrations, or winner notifications of the other Session.

---

### Requirement 12: AWS Infrastructure (SAM)

**User Story:** As an operator, I want all infrastructure defined in a SAM template, so that the entire application can be deployed and torn down reproducibly.

#### Acceptance Criteria

1. THE SAM_Template SHALL define all AWS resources: S3_Bucket, CloudFront_Distribution, REST_API, WebSocket_API, Register_Lambda, Connect_Lambda, Broadcast_Lambda, Connections_Table, and Registrations_Table.
2. THE S3_Bucket SHALL NOT be publicly accessible directly; all access SHALL be routed exclusively through the CloudFront_Distribution using Origin Access Control.
3. THE SAM_Template SHALL configure the CloudFront_Distribution to redirect HTTP to HTTPS.
4. THE Connections_Table and Registrations_Table SHALL each have a TTL attribute (`ttl`) to enable automatic record expiry.
5. WHEN the SAM stack is deployed, THE Deployment_Script SHALL upload the static files to the S3_Bucket automatically.
6. IF the stack already exists WHEN the SAM stack is deployed, THEN THE SAM_Template SHALL update the existing resources without data loss.
7. ALL AWS CLI and SAM CLI commands SHALL use `--profile workshop` and `--region us-east-1`.
