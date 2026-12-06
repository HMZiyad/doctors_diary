# Dental CRM: Frontend UI/UX Documentation

**Version:** 0.1 · **Scope:** Web app (responsive, PWA-ready), usable on phones, tablets, laptops, and large desktop monitors

---

## 1. Design Philosophy: "Calm, Fast, Human"

A dental clinic is a busy, sometimes stressful place. Dentists work with gloves on, receptionists juggle phones and walk-ins, and patients are often anxious. The interface should feel like a **calm, capable assistant**, not a spreadsheet.

### Core principles

| Principle          | What it means in practice                                                                                                        |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| **Calm**           | Soft colors, generous whitespace, no visual clutter. Only one primary action per screen area.                                    |
| **Fast**           | Every frequent task in 3 taps/clicks or fewer. Instant feedback. No waiting on spinners where we can show something first.       |
| **Human**          | Plain, warm language ("Ahmed's next visit is tomorrow at 3 PM") instead of system jargon ("Appointment record #4821 scheduled"). |
| **Safe**           | Dangerous or irreversible actions are clearly marked and reversible when possible. Allergy and medical alerts are never hidden.  |
| **Forgiving**      | Autosave drafts, undo, and clear confirmations. Mistakes shouldn't cost a dentist their notes.                                   |
| **Glove-friendly** | Large touch targets, forgiving tap areas, minimal typing during treatment.                                                       |
| **Adaptive**       | The same product works on a phone in the pocket, a tablet on the chairside arm, and a 27" monitor at reception.                  |

### The "three-second test"

For any screen, a new staff member should be able to answer, within three seconds: _Where am I? What's most important here? What can I do next?_

---

## 2. Who We're Designing For

### 2.1 Primary personas

**Dr. Rahim, the Dentist** 🦷

- Uses a **tablet or desktop at the chairside**, often with gloves
- Needs: patient alerts, the dental chart, today's procedure, quick note-taking
- Frustrations: too many clicks, slow screens, small buttons
- Design focus: large targets, chart-first layouts, voice/templates for notes

**Nusrat, the Receptionist** 📞

- Uses a **desktop or laptop** all day, switches between phone calls and patients
- Needs: calendar, check-in, billing, quick patient search
- Frustrations: hunting through menus, double-booking, unclear payment status
- Design focus: keyboard shortcuts, dense-but-readable views, global search

**Mr. Karim, the Clinic Owner** 📊

- Uses a **phone and laptop**, checks numbers from anywhere
- Needs: income, expenses, outstanding dues, staff performance
- Frustrations: reports that need explanation
- Design focus: glanceable dashboards, plain-language insights

**Sadia, the Patient** 🙂 (patient portal)

- Uses a **phone**, rarely a computer
- Needs: appointments, payments, prescriptions, simple forms
- Frustrations: logging in, confusing bills
- Design focus: mobile-first, minimal steps, reassuring tone

---

## 3. Responsive Strategy

### 3.1 Mobile-first, content-driven

We design for the smallest screen first, then enhance. Layouts adapt to **available space**, not specific devices.

### 3.2 Breakpoints

| Name  | Min width | Typical devices                    | Layout approach                                 |
| ----- | --------- | ---------------------------------- | ----------------------------------------------- |
| `xs`  | 0 px      | Small phones                       | Single column, bottom navigation                |
| `sm`  | 480 px    | Large phones                       | Single column, wider cards                      |
| `md`  | 768 px    | Tablets (portrait)                 | Two-pane where useful, collapsible side rail    |
| `lg`  | 1024 px   | Tablets (landscape), small laptops | Persistent sidebar, multi-column content        |
| `xl`  | 1280 px   | Laptops/desktops                   | Sidebar + main + optional detail panel          |
| `2xl` | 1536 px+  | Large monitors                     | Wider multi-panel layouts, capped content width |

> Use **fluid layouts** (CSS Grid, Flexbox, `clamp()`) between breakpoints. Breakpoints are a safety net, not the only mechanism.

### 3.3 Layout behavior by screen size

| Element                  | Phone                                      | Tablet                                 | Desktop                                 |
| ------------------------ | ------------------------------------------ | -------------------------------------- | --------------------------------------- |
| **Primary navigation**   | Bottom tab bar (5 items max)               | Collapsible left rail (icons + labels) | Persistent left sidebar                 |
| **Secondary navigation** | Tabs in a horizontal scroller              | Tabs under the header                  | Tabs or side sub-nav                    |
| **Patient overview**     | Stacked cards, accordion sections          | Two columns                            | Three columns (info / chart / activity) |
| **Calendar**             | Day view (swipe between days), agenda list | Day with chairs as columns or week     | Full week/day, multi-dentist columns    |
| **Tables**               | Transform into **cards**                   | Table with fewer columns               | Full table, sortable, resizable         |
| **Forms**                | One field per row, large inputs            | Two columns where logical              | Two to three columns, inline help       |
| **Modals**               | Full-screen sheets that slide up           | Centered dialog or side drawer         | Centered dialog or side drawer          |
| **Dental chart**         | Pinch-zoom, tap tooth opens bottom sheet   | Large chart with side panel            | Chart + persistent details panel        |

### 3.4 Responsive rules (do's and don'ts)

✅ **Do**

- Use relative units (`rem`, `%`, `fr`, `vw`) and `min()/max()/clamp()`
- Keep tap targets **at least 44 × 44 px** (48 px preferred in clinical areas)
- Let long content wrap or scroll inside its own container
- Move secondary actions into an overflow ("⋯") menu on small screens
- Respect safe areas (`env(safe-area-inset-*)`) on notched phones
- Test in portrait **and** landscape, at 200% zoom, and with large system fonts

❌ **Don't**

- Hide critical info (allergies, balances, alerts) on small screens
- Use hover-only interactions
- Force horizontal page scrolling
- Use tiny fixed-pixel text
- Rely on color alone for meaning

---

## 4. Visual Design System

### 4.1 Color palette

A calm, clinical-but-friendly palette: cool teal as the brand color, with warm accents for attention.

| Role               | Light mode       | Dark mode | Usage                                           |
| ------------------ | ---------------- | --------- | ----------------------------------------------- |
| **Primary**        | `#0E9AA7` (teal) | `#3CC3CF` | Main buttons, active states, links              |
| **Primary-dark**   | `#0A6F79`        | `#1F8F9B` | Hover/pressed states                            |
| **Background**     | `#F7FAFB`        | `#0F1720` | App background                                  |
| **Surface**        | `#FFFFFF`        | `#17212B` | Cards, panels                                   |
| **Border**         | `#E2E8EC`        | `#2A3744` | Dividers, outlines                              |
| **Text primary**   | `#14232B`        | `#E8EEF2` | Main text                                       |
| **Text secondary** | `#5B6B75`        | `#9AACB8` | Supporting text                                 |
| **Success**        | `#2E9E6B`        | `#4CC38A` | Paid, completed, confirmed                      |
| **Warning**        | `#E0A100`        | `#F2BE3A` | Due soon, attention                             |
| **Danger**         | `#D64545`        | `#F26B6B` | Errors, allergies, overdue, destructive actions |
| **Info**           | `#3B82C4`        | `#6AAEE8` | Notices, tips                                   |

**Rules**

- Maintain **WCAG AA contrast** (4.5:1 text, 3:1 large text and UI components) in both themes.
- Status is never color-only: always pair color with an **icon and/or text label**.
- Medical alerts use **danger red + ⚠️ icon + text**, always.

### 4.2 Dental chart color language

| State                                 | Color               | Also indicated by   |
| ------------------------------------- | ------------------- | ------------------- |
| Healthy                               | Neutral/white tooth | Plain outline       |
| Existing condition (caries, fracture) | Red tones           | Pattern/hatching    |
| Existing restoration (filling, crown) | Blue tones          | Solid fill / symbol |
| Planned treatment                     | Orange/amber        | Dashed outline      |
| Completed treatment                   | Green               | Check mark badge    |
| Missing tooth                         | Gray                | Cross/strikethrough |
| Selected                              | Teal highlight      | Thick outline       |

> Patterns and symbols make the chart readable for color-blind users and in printouts.

### 4.3 Typography

- **Font family:** A clean humanist sans-serif (e.g. _Inter_ or _Source Sans 3_), with system font fallback. For languages like Bangla, Arabic, etc., pair with a well-supported font (e.g. _Noto Sans Bengali_).
- **Fluid type scale** (use `clamp()` so text scales smoothly):

| Token     | Size (mobile → desktop) | Usage                                             |
| --------- | ----------------------- | ------------------------------------------------- |
| `display` | 28 → 36 px              | Dashboard hero numbers                            |
| `h1`      | 24 → 30 px              | Page titles                                       |
| `h2`      | 20 → 24 px              | Section titles                                    |
| `h3`      | 17 → 20 px              | Card titles                                       |
| `body`    | 16 px                   | Default text (never below 16 px on mobile inputs) |
| `small`   | 14 px                   | Secondary text, captions                          |
| `tiny`    | 12 px                   | Badges, timestamps (use sparingly)                |

- Line height: **1.5** for body, **1.25** for headings
- Max line length: **~70 characters** for reading text
- Numbers (money, dates) use **tabular figures** so columns align

### 4.4 Spacing and layout grid

- **Base unit: 4 px.** Scale: 4, 8, 12, 16, 24, 32, 48, 64
- **Content padding:** 16 px (phone) → 24 px (tablet) → 32 px (desktop)
- **Grid:** 4 columns (phone), 8 columns (tablet), 12 columns (desktop)
- **Max content width:** 1440 px for the main app; 720 px for reading/forms

### 4.5 Shape, elevation, and motion

- **Corner radius:** 8 px (inputs, buttons), 12 px (cards), 16 px (sheets/dialogs)
- **Elevation:** subtle shadows, used only to show layering (cards < dropdowns < modals)
- **Motion:** quick and gentle (150 to 250 ms, ease-out). Used to explain change (a card sliding in), never for decoration.
- **Reduced motion:** honor `prefers-reduced-motion` by replacing animations with simple fades

### 4.6 Iconography

- One consistent icon set (outline style, 1.5 px stroke, 24 px grid)
- Icons always accompany labels for primary navigation; icon-only buttons need tooltips and `aria-label`s
- Custom dental icons (tooth, implant, crown, bridge) in the same style

---

## 5. Information Architecture and Navigation

### 5.1 Main navigation (max 7 top-level items)

1. 🏠 **Home** (today's dashboard)
2. 📅 **Calendar**
3. 👥 **Patients**
4. 💳 **Billing**
5. 📦 **Clinic** (inventory, equipment, lab cases, expenses)
6. 📊 **Reports**
7. ⚙️ **Settings**

> Role-based: a receptionist sees fewer items; a dentist's navigation emphasizes Home, Calendar, Patients.

### 5.2 Navigation by device

**Phone: bottom tab bar**

```
┌──────────────────────────────┐
│  Page content                │
│                              │
├──────────────────────────────┤
│ 🏠    📅    👥    💳    ⋯   │
│ Home  Cal  Pts  Bill  More   │
└──────────────────────────────┘
```

- Max 5 items, the rest live under "More"
- Floating action button (➕) for the most common action on a given screen (e.g. new appointment)

**Tablet: collapsible side rail**

```
┌────┬─────────────────────────┐
│ 🏠 │  Page content           │
│ 📅 │                         │
│ 👥 │                         │
│ 💳 │                         │
│ ⋯  │                         │
└────┴─────────────────────────┘
```

**Desktop: full sidebar + top bar**

```
┌───────────┬─────────────────────────────────────┐
│ Logo      │ 🔍 Search patients…       🔔  👤    │
│ 🏠 Home   ├─────────────────────────────────────┤
│ 📅 Cal    │  Page content                       │
│ 👥 Pts    │                                     │
│ 💳 Bill   │                                     │
│ 📦 Clinic │                                     │
│ 📊 Reports│                                     │
│ ⚙️ Settings│                                    │
└───────────┴─────────────────────────────────────┘
```

### 5.3 Global elements

- **Global search** (⌘/Ctrl + K on desktop; search icon on mobile): patients, appointments, invoices
- **Quick actions** (➕ menu): New patient · New appointment · Record payment · Add expense
- **Notifications** (🔔): low stock, overdue payments, appointment changes
- **Breadcrumbs / back button:** always a clear way back; on mobile, a "‹ Back" in the header
- **Patient banner:** while inside a patient record, a sticky header shows name, age, alerts, and balance

---

## 6. Key Screens and Layouts

### 6.1 Home / Today Dashboard

**Purpose:** "What do I need to know and do today?"

**Content (priority order)**

1. Greeting and date, e.g. "Good morning, Dr. Rahim. You have 8 patients today."
2. **Today's schedule** (next patient highlighted)
3. **Needs attention:** overdue payments, unconfirmed appointments, low stock
4. **Today's numbers:** collected, pending, new patients
5. Quick actions

**Desktop layout**

```
┌──────────────────────────────────────────────────────────┐
│ Good morning, Dr. Rahim 👋        Thu, 3 Dec             │
├───────────────────────────────┬──────────────────────────┤
│ Today's schedule              │ Needs attention          │
│ 09:00 Ayesha K.  Check-up ✓   │ ⚠ 3 overdue payments     │
│ 09:30 Tanvir H.  RCT  ● now   │ ⚠ 2 unconfirmed visits   │
│ 10:30 Sadia R.   Filling      │ ⚠ Gloves running low     │
│ ...                           ├──────────────────────────┤
│                               │ Today's numbers          │
│                               │ Collected  12,500        │
│                               │ Pending     4,000        │
└───────────────────────────────┴──────────────────────────┘
```

**Phone layout:** stacked, with a "Next patient" card first, then attention items, then numbers.

---

### 6.2 Patient List

- Search bar always visible at the top; filters in a collapsible panel (bottom sheet on phone)
- **Desktop:** sortable table (name, phone, last visit, balance, tags)
- **Phone:** each patient is a **card**: avatar/initials, name, last visit, balance chip, alert icon
- Alert icons (⚠️ allergy, 💰 balance due) visible in the list
- Empty state: _"No patients yet. Add your first patient to get started."_ with a clear button

---

### 6.3 Patient Overview (the most important screen)

**Sticky patient banner** (always visible)

```
┌──────────────────────────────────────────────────┐
│ ‹  Ayesha Khan · 34 F · ID 1042                  │
│ ⚠ Penicillin allergy   💰 Due: 3,500   📞 Call  │
└──────────────────────────────────────────────────┘
```

**Tabs / sections:** Overview · Chart · Treatment · Visits · Billing · Files · Messages

**Overview content**

- Next appointment and last visit
- Active treatment plan with progress bar
- Medical alerts and history summary
- Recent activity timeline
- Quick actions: Book · Add note · Record payment · Message

**Responsive behavior**

- **Phone:** tabs scroll horizontally; sections stack as cards
- **Tablet:** two columns (summary left, details right)
- **Desktop:** three columns (profile/alerts · chart/plan · timeline)

---

### 6.4 Dental Chart (Odontogram) ⭐

**Purpose:** record and understand a patient's mouth at a glance, quickly.

**Interaction model**

1. **Tap a tooth**, and a panel opens (side panel on tablet/desktop, bottom sheet on phone)
2. Choose **surface(s)** on a mini tooth diagram (M, O, D, B, L)
3. Choose **condition or treatment** from a short list of recent/common options (with search for the rest)
4. Choose **status**: Existing · Planned · Completed
5. Tap **Save**; the chart updates instantly with an undo toast

**Layout**

```
Desktop / Tablet landscape
┌─────────────────────────────────────┬────────────────────┐
│  Upper arch  18 17 16 ... 26 27 28  │ Tooth 36           │
│  Lower arch  48 47 46 ... 36 37 38  │ Surfaces: M O D B L│
│                                     │ Add: [Filling ▾]   │
│  [Adult ▾]  [FDI ▾]  [As of: today] │ Status: ○ Planned  │
│                                     │ History ▾          │
└─────────────────────────────────────┴────────────────────┘

Phone
┌──────────────────────┐
│ Upper arch (pinch    │
│ to zoom, swipe)      │
│ Lower arch           │
├──────────────────────┤
│ Tooth 36 ▲ (sheet)   │
│ Add condition/treatm.│
└──────────────────────┘
```

**Details**

- Pinch-to-zoom and pan on touch; scroll-wheel zoom on desktop
- Toggle: Adult / Child / Mixed · FDI / Universal / Palmer · Crown view / Root view
- **"As of" date picker** to see the chart at any past date
- Long-press (or right-click) a tooth for quick actions
- Tooth tooltip/preview on hover (desktop) or long-press (touch)
- Always show a **legend** (collapsible)

---

### 6.5 Treatment Plan

- Plan displayed as **phases** (accordion), each with items (tooth, procedure, price)
- Drag to reorder items or phases (with up/down buttons as a non-drag alternative)
- Running **total and estimate** visible in a sticky footer
- Actions: _Present to patient_ (clean, patient-friendly view), _Print/PDF_, _Get approval_
- **Patient-friendly view:** large text, simple language, a tooth illustration, and costs, with no jargon

---

### 6.6 Calendar

**Day view (default on phone/tablet)**

- Time on the vertical axis; **chairs or dentists as columns** (swipe horizontally on phone)
- Appointment blocks show patient name, procedure, and status color/icon
- Tap an empty slot to create an appointment (bottom sheet on phone, popover on desktop)
- Drag to move/resize (desktop/tablet); on phone, tap → "Reschedule" for reliability

**Week view:** desktop and tablet landscape only; on phone, replaced by a compact agenda list

**Status colors + icons:** Booked · Confirmed ✓ · Arrived 🟢 · In treatment ● · Completed ✔ · No-show ✕ · Cancelled ⊘

**Phone alternative:** **Agenda list** grouped by time, which is faster to scan one-handed.

---

### 6.7 Billing and Payments

**Invoice screen**

- Header: invoice number, patient, status badge (Paid / Partial / Due / Overdue)
- Line items listed clearly; totals aligned and bold
- Big, clear **"Record payment"** primary button
- Payment history timeline below

**Record payment flow (3 steps max)**

1. Amount (pre-filled with balance; quick chips: _Full · Half · Custom_)
2. Method (Cash · Card · Bank · Mobile wallet)
3. Confirm, then show a receipt with **Share / Print** options

**Installment plans:** visual schedule (a timeline of due dates) with paid/due/overdue states.

**Money display rules**

- Right-align amounts, use tabular figures, and always show the currency
- Negative or due amounts use text + icon, not color alone

---

### 6.8 Clinic: Inventory, Equipment, Lab, Expenses

- **Inventory:** list with stock bars; low-stock items surfaced first with a clear "Reorder" action
- **Equipment:** cards showing warranty status and next maintenance date; overdue maintenance flagged
- **Lab cases:** a **board view** (Sent → In progress → Received → Fitted) on desktop; list view with status filters on phone
- **Expenses:** quick-add form (amount, category, date, receipt photo from camera)

---

### 6.9 Reports

- Start with **plain-language summary cards**: _"This month you earned 245,000, up 8% from last month."_
- Charts: simple line/bar/donut, each with a title that states the insight
- Filters (date range, dentist) in a compact bar; presets such as _Today · This week · This month · Custom_
- Charts adapt: horizontal scroll or simplified view on phone; tap a data point for details
- **Every chart has an accessible data table alternative**
- Export: PDF / Excel

---

### 6.10 Settings

- Grouped sections with clear labels: Clinic · Team & Roles · Billing · Messaging · Templates · Security
- Search within settings
- Dangerous settings (delete data, change roles) separated and clearly marked

---

### 6.11 Patient Portal (mobile-first)

- Home: next appointment card, balance (if any), quick actions (Book / Pay / Prescriptions)
- Big buttons, minimal text, friendly tone: _"Hi Sadia, your next visit is on Sunday at 4 PM."_
- Pre-visit forms and consent signing in a **step-by-step wizard** with progress indicator
- Login via phone OTP (no password to remember)

---

## 7. Component Library

All components are built once and used everywhere. Each defines states: default, hover, focus, active, disabled, loading, error.

### 7.1 Buttons

| Type             | Usage                                                         |
| ---------------- | ------------------------------------------------------------- |
| **Primary**      | The main action (one per area): "Save", "Record payment"      |
| **Secondary**    | Supporting actions: "Cancel", "Print"                         |
| **Ghost / text** | Low-emphasis: "Skip", "View details"                          |
| **Danger**       | Destructive: "Void invoice", "Delete" (requires confirmation) |
| **Icon button**  | Toolbar actions (with tooltip and `aria-label`)               |
| **FAB**          | Mobile primary action ("➕ New appointment")                  |

Sizes: **S** (32 px), **M** (40 px), **L** (48 px, default on touch). Loading state shows a spinner and disables repeat clicks.

### 7.2 Inputs and forms

- Labels always visible above fields (no placeholder-only labels)
- Help text under the field; errors replace help text with a clear message and icon
- Right keyboard per field: `tel`, `email`, `numeric`, date pickers
- **Smart defaults and autofill:** remember last used values (e.g. last payment method)
- Inline validation on blur, not on every keystroke
- Autosave drafts for long forms (clinical notes)
- Specialized inputs: phone with country code, currency, date of birth (with age shown), tooth picker, signature pad

### 7.3 Data display

- **Cards:** the default container on small screens
- **Tables:** sticky header, sortable, row actions, column chooser; converts to cards on phones
- **Badges / chips:** statuses (with icon + text)
- **Timeline:** patient history and activity
- **Stat cards:** big number, label, trend indicator
- **Avatars:** initials fallback, color derived from the name

### 7.4 Feedback

- **Toasts:** short confirmations with **Undo** ("Payment recorded · Undo")
- **Inline alerts:** persistent messages (e.g. allergy banner)
- **Dialogs:** only for decisions that need attention (destructive actions); never for simple notices
- **Skeleton loaders:** instead of blank screens and spinners where possible
- **Progress indicators:** for uploads, multi-step flows

### 7.5 Overlays

- **Bottom sheets** on phone, **side drawers** on tablet/desktop, for editing and detail panels
- **Popovers/menus** for small choices
- **Command palette** (Ctrl/⌘ + K) on desktop for power users

---

## 8. Interaction Patterns

### 8.1 Speed for frequent tasks

| Task                       | Target                           |
| -------------------------- | -------------------------------- |
| Find a patient             | ≤ 2 actions (open search, type)  |
| Book an appointment        | ≤ 4 taps                         |
| Add a procedure to a tooth | ≤ 4 taps                         |
| Record a payment           | ≤ 3 taps                         |
| Write a visit note         | Template + 1 edit, no blank page |

### 8.2 Smart assistance

- **Recent and frequent** choices float to the top of lists
- **Templates and shortcuts** for notes, prescriptions, and messages
- **Predictive search** matching names, phone numbers, and partial IDs
- **Pre-filled forms** from known data (never ask twice for the same info)

### 8.3 Undo over confirm

Prefer **"Done · Undo"** over "Are you sure?" for reversible actions. Use confirmation dialogs only for irreversible or high-impact actions (voiding an invoice, deleting data), and make the dialog explain the _consequence_:

> "Void invoice #1042? Ayesha's balance will return to 3,500. This can't be undone."

### 8.4 Keyboard and gestures

**Desktop shortcuts**

| Key          | Action                          |
| ------------ | ------------------------------- |
| `Ctrl/⌘ + K` | Global search / command palette |
| `N` then `P` | New patient                     |
| `N` then `A` | New appointment                 |
| `/`          | Focus search                    |
| `Esc`        | Close dialog/drawer             |
| `?`          | Show shortcut help              |

**Touch gestures**

- Swipe between days in the calendar
- Pull to refresh lists
- Swipe a list item for quick actions (with visible button alternatives)
- Pinch to zoom on chart and images

> Every gesture must have a visible, non-gesture alternative.

### 8.5 Real-time feel

- Live updates (patient arrived, chair status) appear smoothly without jarring layout shifts
- Optimistic UI: show the result immediately, then confirm in the background; roll back gracefully on failure

---

## 9. Human-Like Content and Microcopy

### 9.1 Voice and tone

**Warm, clear, professional.** Speak like a helpful colleague, not a machine.

| Instead of                         | Say                                                                       |
| ---------------------------------- | ------------------------------------------------------------------------- |
| "Error 422: validation failed"     | "Hmm, that phone number looks incomplete. Could you check it?"            |
| "No records found"                 | "No patients match 'Rah'. Try a different spelling or add a new patient." |
| "Operation successful"             | "Payment saved. Receipt is ready."                                        |
| "Are you sure you want to delete?" | "Delete this note? You can't get it back."                                |
| "Invalid input"                    | "Please enter the amount in numbers, like 1500."                          |
| "Appointment status: NO_SHOW"      | "Didn't arrive"                                                           |

### 9.2 Guidelines

- Use **plain words** and **short sentences**
- Be **specific**: say what happened and what to do next
- Use names: _"Ayesha's next visit"_ rather than _"Patient's next appointment"_
- Never blame the user; explain how to fix it
- Dates in friendly form: _"Tomorrow, 3:00 PM"_, _"Last Tuesday"_, with the full date on hover/tap
- Numbers: formatted with separators and the currency symbol
- Celebrate lightly (_"All caught up 🎉"_), but never in clinical or serious moments
- Medical alerts are **direct and unmissable**, never cute

### 9.3 Empty states

Every empty state has: a friendly line, a short explanation, and a clear next action.

> **No appointments today**
> Enjoy the quiet. Or book a patient in.
> **[ + New appointment ]**

### 9.4 Onboarding

- Short **setup wizard** (clinic info, chairs, working hours, import patients)
- Sample data option so people can explore safely
- Contextual tips shown once, easy to dismiss and to find again in Help
- A "What's new" note after updates

---

## 10. States: Loading, Empty, Error, Offline

| State                   | Design approach                                                                                                            |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Loading**             | Skeleton screens that match the final layout; avoid layout jumps                                                           |
| **Empty**               | Friendly message + primary action (see 9.3)                                                                                |
| **Error (recoverable)** | Inline message near the problem + "Try again"                                                                              |
| **Error (page-level)**  | Calm full-page message, what happened, retry, and contact support option                                                   |
| **Offline**             | A subtle banner: _"You're offline. Changes will sync when you're back online."_ Cached schedule and charts remain viewable |
| **Slow connection**     | Progressive loading: text first, images after; show progress for uploads                                                   |
| **No permission**       | _"You don't have access to billing. Ask your clinic owner if you need it."_                                                |
| **Session expired**     | Preserve unsaved work, ask to log in again, then return to the same screen                                                 |

---

## 11. Accessibility (Built In, Not Bolted On)

Target: **WCAG 2.2 AA**

- **Color contrast** meets AA in light and dark themes
- **Keyboard:** everything reachable and operable; visible focus ring (2 px, high contrast); logical tab order; no keyboard traps
- **Screen readers:** semantic HTML, landmarks, ARIA only where needed, live regions for toasts and async updates
- **Touch targets** ≥ 44 px, with spacing between them
- **Text scaling:** layout works up to 200% zoom and with large system fonts
- **No color-only meaning;** icons/labels accompany all statuses
- **Forms:** labels tied to inputs, errors announced and linked via `aria-describedby`
- **Dental chart:** has an alternative **list view** ("Tooth 36: occlusal filling, completed 12 Mar") and keyboard navigation between teeth
- **Charts:** data table alternative and descriptive summaries
- **Motion:** respects reduced-motion preference
- **Language and direction:** `lang` attributes, full **RTL support** where needed
- Include accessibility checks in design review and automated testing (axe) plus manual screen-reader passes

---

## 12. Performance and Technical Guidelines

### 12.1 Experience targets

- First meaningful content in **< 1.5 s** on a mid-range phone on 4G
- Interactions respond in **< 100 ms**; navigation in **< 300 ms** perceived
- Chart pan/zoom at **60 fps**
- Core Web Vitals: good LCP, INP, CLS

### 12.2 Techniques

- **Code splitting** per route; lazy-load heavy modules (chart, reports, image viewer)
- **Optimized images:** responsive `srcset`, modern formats (WebP/AVIF), thumbnails first, full resolution on demand
- **Virtualized lists** for long patient/invoice lists
- **Caching and background sync** (stale-while-revalidate) for instant screens
- **Debounced search** with request cancellation
- **PWA:** installable, service worker caches the app shell and today's schedule
- **Avoid layout shift:** reserve space for images, charts, and async content

### 12.3 Suggested implementation stack

| Area          | Suggestion                                                                         |
| ------------- | ---------------------------------------------------------------------------------- |
| Framework     | React + Next.js (TypeScript)                                                       |
| Styling       | Tailwind CSS with design tokens (CSS variables)                                    |
| Components    | A headless, accessible primitive library (e.g. Radix UI) + our own styled layer    |
| Data fetching | TanStack Query (caching, optimistic updates)                                       |
| Forms         | React Hook Form + Zod validation                                                   |
| Charts        | Lightweight chart library with accessible fallbacks                                |
| Dental chart  | Custom SVG component (crisp at any size, easy to style and make accessible)        |
| Icons         | One consistent set + custom dental icons                                           |
| i18n          | `next-intl` / `i18next` with ICU message formats                                   |
| Testing       | Component tests, Playwright (cross-device), axe (accessibility), visual regression |
| Docs          | Storybook for the component library                                                |

### 12.4 Design tokens

Colors, spacing, radii, shadows, and typography live as **tokens** (CSS variables), so light/dark mode, white-labeling, and future rebrands are a config change, not a rewrite.

---

## 13. Theming, Localization, and Personalization

- **Light / dark / system** themes; high-contrast option
- **Languages:** all text externalized; layouts tolerate longer strings (+30%)
- **Local formats:** dates, numbers, currency, and calendars by locale
- **Right-to-left** mirrored layouts using logical CSS properties (`margin-inline-start`, etc.)
- **Clinic branding:** logo and accent color customizable (within contrast limits)
- **User preferences:** density (comfortable / compact), default calendar view, tooth numbering system, text size

---

## 14. Design Process and Quality Checklist

### 14.1 Before building a screen

- [ ] Who uses it, and in what situation (device, hands free or busy, time pressure)?
- [ ] What is the **one primary action**?
- [ ] What must never be hidden (alerts, balances, status)?
- [ ] How does it look on phone, tablet, and desktop?
- [ ] What are the loading, empty, error, and offline states?

### 14.2 Definition of Done (UI)

- [ ] Works at **320 px to 2560 px** widths, portrait and landscape
- [ ] Touch targets ≥ 44 px; no hover-only functions
- [ ] Keyboard and screen-reader tested
- [ ] AA contrast in light and dark themes
- [ ] Copy reviewed for tone and clarity
- [ ] All states designed (loading / empty / error / offline / no-permission)
- [ ] Tested at 200% zoom and with long names/text and RTL if applicable
- [ ] Performance budget respected
- [ ] Usability-tested with at least one real dentist or receptionist

### 14.3 Usability testing plan

- Test with **real clinic staff** early (paper or Figma prototypes), then with working builds
- Key tasks: book a patient, chart a filling, create a treatment plan, record a partial payment, find today's overdue balances
- Measure: task success, time on task, errors, and satisfaction (SUS)
- Test on real devices: a budget Android phone, an iPad, a laptop, and a large monitor

---

## 15. Quick Reference: Responsive Cheat Sheet

| Need             | Phone                      | Tablet             | Desktop                   |
| ---------------- | -------------------------- | ------------------ | ------------------------- |
| Navigate         | Bottom tabs                | Side rail          | Sidebar                   |
| See a list       | Cards                      | Compact table      | Full table                |
| Edit something   | Full-screen sheet          | Side drawer        | Side drawer / dialog      |
| Pick a date/time | Native pickers             | Native or custom   | Custom popover            |
| See the chart    | Full width, pinch-zoom     | Chart + side panel | Chart + persistent panel  |
| Main action      | FAB / sticky bottom button | Header button      | Header button + shortcut  |
| Search           | Header icon → full-screen  | Header field       | Header field + `Ctrl/⌘ K` |

---

## 16. Next Steps

1. Build low-fidelity wireframes for the 6 core screens (Dashboard, Patient Overview, Dental Chart, Calendar, Treatment Plan, Billing)
2. Create the design tokens and a base component kit in Storybook
3. Prototype the **dental chart interaction** first, as it carries the highest UX risk
4. Run a first usability session with 3 to 5 dentists and receptionists
5. Iterate, then implement screens in the MVP order from the system design

---

_Living document: update as research and testing reveal what real clinics need._
