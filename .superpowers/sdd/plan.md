# Admin Dashboard UI Improvement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Improve the UI/UX of the school admin dashboard, creating a "Command Center" dashboard that is intuitive, visually consistent with the Indian notebook aesthetic, and easier to scan.

**Architecture:** Transition from flat tables to a card-based layout for classes. Add a high-level summary header for key metrics. Use notebook-themed status highlights (yellow for actions, blue for structure).

**Tech Stack:** React, CSS (existing styles), React Router.

**Spec:** Redesign the `SchoolPage` in `client/src/pages/Admin.jsx`.

## Global Constraints
- Must maintain the Indian school notebook theme (`--ink`, `--cover`, `--yellow`, etc.).
- Responsive down to mobile (existing breakpoint at 860px).
- Accessibility: focus states, reduced motion, clear labels.

## Review Focus
- Class-to-teacher assignment: Does the new card UI make it clear which classes need teachers?
- Sync action: Is it immediately discoverable in the new header/action bar?
- Mobile responsiveness: Do the cards wrap gracefully at small screen sizes?
- Accessibility: Are the new interactive elements keyboard-navigable with clear focus states?
- Data density: Does the card layout provide enough info without requiring too much scrolling compared to the table?

---

### Task 1: Create Metrics Header and Action Bar

**Files:**
- Modify: `client/src/pages/Admin.jsx`

**Interfaces:**
- Produces: `SummaryMetrics` component, updated `ActionButtons` layout.

- [ ] **Step 1: Define SummaryMetrics component**
Create a section above "Classes" that shows counts for Teachers, Classes, and Students based on `data`.

- [ ] **Step 2: Update StaffPage Actions**
Refactor the action bar in `SchoolPage` to use the new layout style (e.g., placing buttons in a `row` with proper gap).

- [ ] **Step 3: Run check**
Verify the UI renders the metrics correctly and actions are accessible.

- [ ] **Step 4: Commit**
```bash
git add client/src/pages/Admin.jsx
git commit -m "add metrics header and refactor action bar"
```

### Task 2: Implement Class Card Layout

**Files:**
- Modify: `client/src/pages/Admin.jsx`
- Modify: `client/src/styles.css`

**Interfaces:**
- Consumes: `data.classes`
- Produces: `ClassCard` component.

- [ ] **Step 1: Add card styles to `client/src/styles.css`**
Add styles for `.class-card` (or modify existing `.class-card` if reusable) to support the dashboard view.

- [ ] **Step 2: Implement `ClassCard` component in `Admin.jsx`**
Map `data.classes` to individual cards. Show class name, teacher name, and student count.

- [ ] **Step 3: Add conditional highlighting**
If `c.teacher` is missing, add a yellow background or border to the card to prompt assignment.

- [ ] **Step 4: Run check**
Verify class cards are rendered and responsive.

- [ ] **Step 5: Commit**
```bash
git add client/src/pages/Admin.jsx client/src/styles.css
git commit -m "implement class card dashboard layout"
```

### Task 3: Final Polish and Accessibility

**Files:**
- Modify: `client/src/pages/Admin.jsx`

**Interfaces:**
- Produces: Final dashboard view.

- [ ] **Step 1: Integrate Teacher/Class Add dialogs**
Ensure the dialogs for adding teachers and classes remain consistent with the new card-based flow.

- [ ] **Step 2: Accessibility check**
Verify tab order and ARIA labels for cards and buttons.

- [ ] **Step 3: Run full integration tests**
Verify the full flow: View school -> See summary -> Add/Manage Class -> Sync.

- [ ] **Step 4: Commit**
```bash
git add client/src/pages/Admin.jsx
git commit -m "finalize admin dashboard redesign and accessibility improvements"
```
