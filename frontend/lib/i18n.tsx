"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { viCore } from "./vi-core";
import { viClinic } from "./vi-clinic";
export const LOCALES = ["en", "vi", "hi", "fr", "es", "zh"] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  hi: "हिन्दी",
  vi: "Tiếng Việt",
  fr: "Français",
  es: "Español",
  zh: "简体中文",
};

const STORAGE_KEY = "queueless.locale";
const LOCALE_CHANGED_EVENT = "queueless:locale-changed";

/** Last locale chosen in this tab; fallback when localStorage is unavailable. */
let memoryLocale: Locale = "en";

/** English is the source of truth; every other locale must match its keys. */
const en = {
  "brand.tagline": "Smart Hospital Flow",

  "nav.liveOpds": "Live OPDs",
  "nav.checkToken": "Check My Token",
  "nav.staff": "Staff",
  "nav.hospital": "Hospital",
  "nav.admin": "Admin",
  "nav.signIn": "Sign in",

  "common.backHome": "← Back to Home",
  "common.checkToken": "Check My Token →",
  "common.refresh": "↻ Refresh",
  "common.refreshing": "Refreshing...",
  "common.retry": "Retry",
  "common.minutes": "min",
  "common.print": "🖨️ Print token slip",
  "common.loading": "Loading...",
  // Shared admin/doctor strings (round 91, report proposal batch 2).
  "common.publicView": "Public View ↗",
  "common.retrying": "Retrying…",
  "common.loadingEllipsis": "Loading…",
  "common.errorTimeout": "The server took too long to answer. Please try again.",
  "common.department": "Department",

  // Shared request failure / loading state copy (fetch-state helper). Plain
  // language for patients, distinct from the operator-facing error.offline* keys.
  "state.offlineTitle": "Can't reach the hospital server",
  "state.offlineBody":
    "Your device may be offline, or the hospital server is temporarily unreachable. Check your connection and try again.",
  "state.timeoutTitle": "This is taking too long",
  "state.timeoutBody":
    "The hospital server did not respond in time. It may be waking up. Please try again in a moment.",
  "state.errorTitle": "Something went wrong",
  "state.errorBody":
    "We could not load this information right now. Please try again.",

  // Portal polling: last good data stays on screen but is marked as older.
  "state.staleTitle": "Showing older data",
  "state.staleBody":
    "Showing data from {time}. The latest refresh failed, so this may be out of date.",
  "state.staleBodyUnknown":
    "Showing older data. The latest refresh failed, so this may be out of date.",
  "state.retryRefresh": "Refresh now",
  "hospital.emptyDept":
    "No departments yet. Add your first department below to set up OPD hours and specialists.",
  "twin.emptyAction":
    "No dispatch rooms exist yet. Open the reception desk to create rooms and open shifts.",
  "doctorRoom.emptyNoRoomsAction":
    "No dispatch rooms are configured yet. Ask an admin to create a room and open a shift.",
  "doctorRoom.emptyPickRoomAction":
    "Choose a room above to see the patient currently in it and the waiting queue.",

  "a11y.skipToContent": "Skip to main content",

  "notFound.title": "Page not found",
  "notFound.description":
    "This link does not exist. If you followed a queue link, open your token from the home page with your mobile number.",

  "live.title": "Department wait times",
  "live.summary": "{open} of {total} departments open · {waiting} waiting",
  "live.noEstimate": "Unavailable",
  "live.updated": "Updated {time}",
  "live.fetching": "Fetching live data...",

  "error.offlineTitle": "⚠️ Queue Server Offline",
  "error.offlineDescription":
    "FastAPI backend is currently unreachable at {url}. If this is the first request in a while, the free-tier server may be waking up — wait about 50 seconds and press Refresh. Operators: check that the backend is running and redeployed.",

  "card.inQueue": "Waiting",
  "card.estWait": "Estimated wait",
  "card.nowServing": "Now serving",
  "card.noneActive": "None active",
  "card.noOpds": "No OPD records currently active.",

  "status.available": "Available",
  "status.busy": "Busy",
  "status.onBreak": "On break",
  "wait.noWait": "No wait",

  "how.stepLabel": "STEP {number}",

  "features.privacy.title": "Privacy",

  "footer.home": "Home",
  "footer.check": "Check Token",
  "footer.get": "Get Token",
  "footer.doctor": "Doctor Console",
  "footer.sections": "All Portals",

  "verify.title": "Verify Your Mobile",
  "verify.subtitle":
    "Verify your mobile number before getting your hospital queue token.",
  "verify.mobileLabel": "Mobile Number",
  "verify.sendHint": "We'll send a verification code to this number.",
  "verify.sendOtp": "Send OTP",
  "verify.sending": "Sending OTP...",
  "verify.sentTo": "OTP sent to {phone}",
  "verify.devOtp": "Prototype OTP: {code}",
  "verify.checkMessages": "Check your messages for the 6-digit code.",
  "verify.otpLabel": "Enter OTP",
  "verify.otpPlaceholder": "Enter 6-digit OTP",
  "verify.verify": "Verify & Continue",
  "verify.verifying": "Verifying...",
  "verify.resendIn": "Resend OTP in {seconds}s",
  "verify.resend": "Resend OTP",
  "verify.changeNumber": "Change Mobile Number",
  "verify.sentNotice": "OTP sent successfully. It expires in 5 minutes.",
  "verify.security": "🔒 Your mobile number is securely handled by QueueLess.",
  "verify.errorPhone": "Please enter a valid mobile number for the selected country.",
  "verify.smsUnavailable": "SMS is unavailable for this number. Try again later or visit reception.",
  "verify.smsConnection": "We can’t check SMS availability",
  "verify.smsRecovery": "Try again or ask for help at reception.",
  "verify.smsRegion": "SMS unavailable for {dial}",
  "verify.smsAlternative": "Select another calling code if you have a different number, or visit reception.",
  "verify.smsChecking": "Checking SMS availability…",
  "verify.errorVerify": "Verification failed. Please try again.",
  "verify.errorEnterOtp": "Please enter the OTP.",
  "verify.errorUnreachable":
    "Unable to reach the QueueLess server. Please try again.",

  "register.title": "Get Your Token",
  "register.subtitle":
    "Your mobile number has been verified. Complete your details to join the queue.",
  "register.verified": "Mobile Verified",
  "register.nameLabel": "Full Name",
  "register.namePlaceholder": "Enter your full name",
  "register.ageLabel": "Age",
  "register.agePlaceholder": "Age",
  "register.departmentLabel": "Department",
  "register.departmentPlaceholder": "Select department",
  "register.priorityLabel": "Priority",
  "register.priorityNote":
    "Priority should follow the hospital's authorized workflow rules.",
  "register.symptomsLabel": "Symptoms",
  "register.optional": "(Optional)",
  "register.symptomsPlaceholder": "Describe your symptoms briefly",
  "register.submit": "Get My Token",
  "register.submitting": "Creating your token...",
  "register.linkNote":
    "Your verified mobile number will be linked to this queue registration.",
  "register.consent":
    "By registering you agree that QueueLess may process your mobile number and visit details to run the queue, as described in the",
  "register.consentLink": "Privacy Policy.",
  "register.security": "🔒 Your information is securely handled by QueueLess.",
  "register.errorName": "Please enter your name.",
  "register.errorAge": "Please enter your age.",
  "register.errorAgeValid": "Please enter a valid age.",
  "register.errorDepartment": "Please select a department.",
  "register.errorGeneric":
    "Unable to create your token. Please make sure the QueueLess server is running.",

  "dept.general": "General Medicine",
  "dept.dental": "Dental",
  "dept.cardiology": "Cardiology",
  "dept.gastro": "Gastroenterology",
  "dept.orthopedics": "Orthopedics",
  "dept.neurology": "Neurology",
  "dept.emergency": "Emergency",
  "dept.surgery": "Surgery",
  "dept.general_medicine": "General Medicine Ward",
  "dept.icu": "Intensive Care Unit",

  "priority.regular": "Regular",
  "priority.emergency": "Emergency",
  "priority.elderly": "Elderly",
  "priority.pregnant": "Pregnant",
  "priority.follow_up": "Follow-up",

  "check.title": "Check Your Token",
  "check.kicker": "Patient Queue Lookup",
  "check.subtitle":
    "Use the number you registered with.",
  "check.phoneLabel": "Mobile Number",
  "check.submit": "Find My Queue Status →",
  "check.searching": "Searching Records...",
  "check.notFound":
    "No active record found for this mobile number. Would you like to get a new token?",
  "check.registerNow": "Register for an OPD token now →",
  "check.newHere": "New to the hospital today?",
  "check.getNew": "Get a new token",
  "check.security":
    "🔒 Only verified records matching your registered mobile number are accessible. Private medical information is never publicly displayed.",

  "queue.title": "Your Queue",
  "queue.subtitle": "Track your position while you wait.",
  "queue.yourToken": "Your Token",
  "queue.departmentSuffix": "{department} Department",
  "queue.patient": "Patient",
  "queue.status": "Status",
  "queue.priority": "Priority",
  "queue.positionTitle": "Your Current Position",
  "queue.live": "LIVE",
  "queue.currentlyServing": "Currently Serving",
  "queue.patientsAhead": "Patients Ahead",
  "queue.yourPosition": "Your Position",
  "queue.estWait": "Estimated Wait",
  "queue.liveMessage": "Queue is live",
  "queue.autoRefresh": "Your queue information automatically refreshes every 5 seconds.",
  "queue.updated": "Updated {time}",
  "queue.registrationDetails": "Registration Details",
  "queue.age": "Age",
  "queue.phone": "Phone",
  "queue.security": "🔒 Your queue information is securely handled by QueueLess.",
  "queue.leave": "Cancel token",
  "queue.cancelQuestion": "Cancel this token?",
  "queue.yesLeave": "Yes, cancel token",
  "queue.keepWaiting": "Keep waiting",
  "queue.cancelling": "Cancelling...",
  "queue.newToken": "Get a new token →",
  "queue.completedTitle": "Visit completed",
  "queue.completedDescription":
    "Your consultation is finished. Take care, and follow any advice given by the doctor.",
  "queue.cancelledTitle": "Token cancelled",
  "queue.skippedTitle": "Token skipped",
  "queue.inactiveDescription":
    "This token is no longer active. You can register for a new token at any time.",
  "queue.errorLoad": "Unable to load your queue information.",
  "queue.errorUnavailable": "Queue information unavailable",
  "queue.errorPatientMissing": "Patient information could not be found.",
  "queue.loading": "Loading your queue...",
  "queue.slip.kicker": "QueueLess · OPD Token Slip",
  "queue.slip.patient": "Patient",
  "queue.slip.age": "Age",
  "queue.slip.mobile": "Mobile",
  "queue.slip.priority": "Priority",
  "queue.slip.printed": "Printed",
  "queue.slip.note":
    "Keep this slip with you. Your queue position is shown on the QueueLess dashboard and refreshes every 5 seconds.",
  "queue.cancelFailed": "Could not cancel this token.",

  "status.awaitingRoom": "Waiting for a room",
  "status.absent": "Marked absent",
  "queue.awaitingRoomHint": "Reception has your token. Your queue position will appear once staff assign a room.",
  "status.waiting": "Waiting",
  "status.called": "Called",
  "status.consulting": "Consulting",
  "status.completed": "Completed",
  "status.skipped": "Skipped",
  "status.cancelled": "Cancelled",

  "login.kicker": "QueueLess Portals",
  "login.adminTitle": "Admin Sign In",
  "login.adminSubtitle": "Operations, analytics and oversight for the hospital.",
  "login.hospitalTitle": "Hospital Sign In",
  "login.hospitalSubtitle": "Manage departments, OPD hours and specialists.",
  "login.staffTitle": "Staff Sign In",
  "login.staffSubtitle": "Call, consult and complete patients from the console.",
  "login.patientTitle": "Patient Sign In",
  "login.patientSubtitle": "Verify with an email code",
  "login.employeeCode": "Employee code",
  "login.codePlaceholder": "e.g. ADM-001",
  "login.pin": "PIN",
  "login.pinPlaceholder": "4–8 digits",
  "login.submit": "Sign in",
  "login.signingIn": "Signing in...",
  "login.signOut": "Sign out",
  "login.errorInvalid": "Check your employee code, PIN and email if entered.",
  "login.errorRateLimited": "Too many attempts. Wait a minute and try again.",
  "login.errorUnreachable": "Unable to reach the QueueLess server. Please try again.",
  "login.roleMismatch": "That code belongs to the {role} section.",
  "login.openSection": "Open {section} →",
  "login.role.admin": "Admin",
  "login.role.hospital": "Hospital",
  "login.role.staff": "Staff",
  "login.patientHint": "Enter your phone number and linked email to receive a one-time code. If not linked, use a backup method first.",
  "login.patientCta": "Sign in by email →",
  "login.patientSignedIn": "Signed in as +91 {phone}",
  "login.continueToken": "Open my queue →",
  "login.patientSecurity": "🔒 Your verified mobile number unlocks only your own tokens.",
  "login.security": "🔒 Your session belongs to your employee code.",
  "login.patientHow": "How it works",
  "login.patientStep1": "Verify with an email code.",
  "login.patientStep2": "Register with your name and department to get a token.",
  "login.patientStep3": "Track your live position and head over when it is your turn.",
  "login.otherSections": "Choose a different section",

  "sections.kicker": "Portal access",
  "sections.title": "Choose your section",
  "sections.subtitle": "QueueLess has four sections. Each one has its own sign-in and only shows what that role is allowed to see.",
  "sections.patient.title": "Patient",
  "sections.patient.description": "Register for an OPD token, track your position and leave the queue.",
  "sections.patient.criterion1": "Verify with an email code",
  "sections.patient.criterion2": "Sees only their own tokens and details",
  "sections.patient.cta": "Sign in by email",
  "sections.patient.secondary": "Check my token",
  "sections.patientContinue": "Open my queue →",
  "sections.patientSignedIn": "Verified +91 {phone}",
  "sections.staff.title": "Staff",
  "sections.staff.description": "Doctors and attendants run the live OPD queue.",
  "sections.staff.criterion1": "Employee code + PIN",
  "sections.staff.criterion2": "Call, consult, complete or skip patients",
  "sections.staff.cta": "Staff sign in",
  "sections.hospital.title": "Hospital",
  "sections.hospital.description": "Hospital managers configure departments, doctors and OPD hours.",
  "sections.hospital.criterion1": "Employee code + PIN",
  "sections.hospital.criterion2": "Departments, specialists and availability",
  "sections.hospital.cta": "Hospital sign in",
  "sections.admin.title": "Admin",
  "sections.admin.description": "Administrators oversee hospital-wide flow, bottlenecks and analytics.",
  "sections.admin.criterion1": "Employee code + PIN",
  "sections.admin.criterion2": "Full hospital-wide oversight",
  "sections.admin.cta": "Admin sign in",
  "sections.signedInAs": "Signed in as {name}",
  "sections.continue": "Continue →",
  "sections.issuedNote": "Employee codes are issued by the hospital administrator. Patients never need a code.",

  "hospital.title": "Hospital Setup",
  "hospital.subtitle": "Departments, OPD hours and specialists.",
  "hospital.departments": "Departments",
  "hospital.doctors": "Doctors",
  "hospital.addDepartment": "Add department",
  "hospital.codePlaceholder": "code (e.g. ent)",
  "hospital.name": "Name",
  "hospital.description": "Description",
  "hospital.timing": "OPD hours",
  "hospital.timingPlaceholder": "9 AM - 5 PM",
  "hospital.save": "Save",
  "hospital.cancel": "Cancel",
  "hospital.edit": "Edit",
  "hospital.active": "Active",
  "hospital.inactive": "Inactive",
  "hospital.deactivate": "Deactivate",
  "hospital.confirmDeactivate": "Deactivate {name}?",
  "hospital.activate": "Activate",
  "hospital.addDoctor": "Add doctor",
  "hospital.doctorName": "Doctor name",
  "hospital.specialization": "Specialization",
  "hospital.room": "Room",
  "hospital.noDoctors": "No doctors yet. Add one to set OPD hours.",
  "hospital.needDoctorForTiming": "Add a doctor before setting OPD hours.",
  "hospital.available": "Available",
  "hospital.markBreak": "Mark on break",
  "hospital.markAvailable": "Mark available",
  "hospital.editDoctor": "Edit doctor",
  "hospital.errorLoad": "Unable to load hospital data.",
  "hospital.errorSave": "Could not save changes.",

  // Clinic 3D map (/clinic-2d) — UI chrome only. Room/department names,
  // codes and zone names stay in the data module and remain untranslated.
  "clinic.loading3d": "Loading 3D map…",
  "clinic.pageTitle": "3D Clinic Map — Floor 1",
  "clinic.searchLabel": "Search clinics by name or code",
  "clinic.searchPlaceholder": "Department, room or service",
  "clinic.clearSearch": "Clear search keywords",
  "clinic.clearFilters": "Clear all search and filters",
  "clinic.filterZone": "Filter by zone",
  "clinic.filterCategory": "Filter by specialty group",
  "clinic.filterOpen": "Filter by open status",
  "clinic.onlyOpen": "Show only open rooms",
  "clinic.modeOverview": "Overview",
  "clinic.modeWalk": "Walk",
  "clinic.dockControls": "Move controls outside the map",
  "clinic.floatControls": "Float controls over the map",
  "clinic.inside": "Look inside",
  "clinic.exitRoom": "Exit {code}",
  "clinic.atDoor": "Go to door",
  "clinic.openDoor": "Open door",
  "clinic.closeDoor": "Close door",
  "clinic.startAtGate": "Walk from entrance",
  "clinic.previewRoom": "Look inside {code}",
  "clinic.detailDoctor": "In charge",
  "clinic.detailHours": "OPD hours",
  "clinic.detailOffHours": "Outside OPD hours",
  "clinic.detailLocation": "Location",
  "clinic.detailServices": "Room services",
  "clinic.listSort": "Sort",
  "clinic.showAllRooms": "View all rooms",
  "clinic.listEmpty": "No matching rooms",

  // Clinic 2D/3D batch 2 P1 (round 83, 20 keys; only resultsCount has {n}).
  "clinic.skipRoomList": "Skip to room list",
  "clinic.home": "Home",
  "clinic.pageTitle2d": "2D Clinic Map — Floor 1",
  "clinic.zoneLabel": "Zone:",
  "clinic.categoryLabel": "Group:",
  "clinic.openNow": "Open now",
  "clinic.closed": "Not accepting patients",
  "clinic.zoomIn": "Zoom in map",
  "clinic.zoomOut": "Zoom out map",
  "clinic.homeView": "View full map",
  "clinic.fullscreenEnter": "Open fullscreen map",
  "clinic.hintOverview": "Drag to rotate · Scroll to zoom · 1/2 to switch mode · Home for full view",
  "clinic.run": "Run",
  "clinic.runHint": "Switch 1×, 3×, 5×. Hold Shift or push the stick beyond the ring for 5×.",
  "clinic.mapCode": "Map room",
  "clinic.hintWalk": "W A S D to move · Shift to run · Q/E to turn · Esc for overview · Home for full view",
  "clinic.hint2d": "Tap a room to view · Pinch or scroll to zoom · Arrow keys move, Enter selects a room when the map is focused",
  "clinic.journeyTitle": "Sample visit",
  "clinic.journeyCta": "Start tour",
  "clinic.endTour": "End tour",
  "clinic.filters": "Filters",
  "clinic.forecourt": "Front plaza",
  "clinic.visitForecourt": "Preview the front plaza",
  "clinic.kioskView": "QR kiosks",
  "clinic.counterView": "Reception desks",
  "clinic.waitingView": "Waiting hall",
  "clinic.gateHelp": "Facing the clinic, turn right for tickets and reception (P203) or left for seating (P303).",
  "clinic.deskHelp": "Two kiosks are to the left of desks 01–04. Select one to get a ticket or scan the QR code with your phone.",
  "clinic.waitHelp": "Check the displays for your ticket number and counter.",
  "clinic.viewDetails": "View {code} details",
  "clinic.legendTitle": "Area legend",
  "clinic.resultsCount": "{n} matching rooms",
  "clinic.opdQueue": "OPD queue",

  // Clinic 2D/3D batch 2 P2 (round 84, first 20 in report order; all static).
  "clinic.searchShortcutTitle": "Press / to search rooms",
  "clinic.fullscreenExit": "Exit fullscreen",
  "clinic.fullscreenExitTitle": "Exit fullscreen (Esc)",
  "clinic.fullscreenEnterTitle": "Open fullscreen map (f, Esc to exit)",
  "clinic.homeViewTitle": "View full map (0)",
  "clinic.zoomInTitle": "Zoom in map (+)",
  "clinic.zoomOutTitle": "Zoom out map (-)",
  "clinic.zoomAtMax": "Maximum zoom reached",
  "clinic.zoomAtMin": "Minimum zoom reached",
  "clinic.zoomControls": "Zoom controls",
  "clinic.modeGroup": "3D map view modes",
  "clinic.map3dLabel": "3D map, floor 1",
  "clinic.map2dLabel": "2D floor plan, floor 1",
  "clinic.detailPanelLabel": "Room details and room list",
  "clinic.roomFunction": "Function room",
  "clinic.waitingSim": "Waiting (illustrative)",
  "clinic.noWaitingPerson": "No one waiting",
  "clinic.noQueue": "No queue",
  "clinic.queueBusy": "Long queue",
  "clinic.journeyNextTitle": "Continue the journey",
  // Clinic 2D/3D batch 2 P2 (round 85, next 20 in report order; all static).
  "clinic.journeyFirstStep": "First step",
  "clinic.journeyLastStep": "Last step",
  "clinic.journeyFirstStepLabel": "This is the first step of the journey",
  "clinic.journeyLastStepLabel": "This is the last step of the journey",
  "clinic.journeyPrevLabel": "← Previous:",
  "clinic.journeyNextLabel": "Next:",
  "clinic.pickerPrev": "Previous",
  "clinic.nearestRooms": "Nearest rooms",
  "clinic.relatedRooms": "Related rooms",
  "clinic.routeFromGate": "Directions from main gate",
  "clinic.routeFromAmbulance": "Directions from ambulance bay",
  "clinic.hideRoute": "Hide route",
  "clinic.copyLink": "Copy link",
  "clinic.linkCopied": "Link copied",
  "clinic.pickerSelect": "Choose room",
  "clinic.pickerGroup": "Choose a room with the keyboard",
  "clinic.pickerCurrent": "Go to selected room",
  "clinic.dragToWalk": "Drag to walk",
  "clinic.viewAll": "View all",
  // Clinic batch2 P2 remaining 45 keys (round 88; clinic.2dWaitSimLower skipped as duplicate of clinic.waitingSim).
  "clinic.roomListTitle": "Room list",
  "clinic.sortRelevance": "By relevance",
  "clinic.sortMapOrder": "By map order",
  "clinic.emptyOpen": "No open rooms match the current filters.",
  "clinic.emptySearch": "No rooms found. Try another keyword, e.g. “cardiac”, “pediatric”, “emergency”.",
  "clinic.filterNoneTitle": "No rooms match the current filters",
  "clinic.hintTouchShort": "Tap a room to view · Pinch to zoom",
  "clinic.walkTitle": "In walk mode",
  "clinic.resetRouteLabel": "Return to route start",
  "clinic.resetRouteText": "Back to gate",
  "clinic.orbitLeft": "Rotate view left",
  "clinic.orbitRight": "Rotate view right",
  "clinic.turnLeftHold": "Hold to turn left while walking",
  "clinic.turnRightHold": "Hold to turn right while walking",
  "clinic.turnLeftTitle": "Turn left (Q)",
  "clinic.turnRightTitle": "Turn right (E)",
  "clinic.turnLeftHoldTitle": "Hold to turn left (Q)",
  "clinic.turnRightHoldTitle": "Hold to turn right (E)",
  "clinic.holdForward": "Hold to move forward",
  "clinic.holdBack": "Hold to move back",
  "clinic.footerNote": "Wayfinding note: Main gate (South) → Lobby P404 → Reception P203 to register → Waiting area P303 → Clinic rooms by department. West Wing has vaccination, blood draw and infusion. Emergency (ER), ICU and Operating Rooms are in East Wing — ambulances use the separate east entrance, not the main gate. Waiting counts on the map are illustrative; see actual queues at",
  "clinic.webglError": "Could not load the 3D map. The room list below still lets you select and view room details.",
  "clinic.webglRecovering": "3D graphics were interrupted and are recovering… The room list below is still usable.",
  "clinic.journeyRouteError": "Could not build the journey route.",
  "clinic.copyLinkTitle": "Copy link to {code} — {name}",
  "clinic.sortStatus": "Sorting by: {label}",
  "clinic.listCount": "Room list ({n})",
  "clinic.headerMeta3d": "{rooms} rooms · {open} open · Select a room for directions",
  "clinic.headerMeta2d": "{rooms} rooms · {open} open · Tap a room for details & directions from the main gate",
  "clinic.waitBusyBadge": "Long wait ~{mins} min (illustrative)",
  "clinic.waitBadge": "Wait ~{mins} min (illustrative)",
  "clinic.waitCardLine": "~{n} people waiting · estimated ~{mins} min (illustrative)",
  "clinic.waitPanelLine": "~{n} people · estimated wait ~{mins} min",
  "clinic.2dReceptionNote": "Show reception P203",
  "clinic.mapLink": "Clinic map",
  "clinic.tokenScope": "This token joins the department queue. It does not reserve a room.",
  "clinic.departmentToken": "Get token: {department}",
  "clinic.staffHelp": "No online registration for this room. Ask staff for help.",
  "clinic.2dClosedNotice": "Not accepting patients. Listed hours: {hours}.",
  "clinic.2dBadgeOpenShort": "Open",
  "clinic.2dBadgeClosedShort": "Closed",
  "clinic.2dWaitShort": "wait (sim)",
  "clinic.longWait": "Long wait",
  // Clinic batch3 P1+P2 (round 93; 15 proposed, 11 unique after 4 cross-doc dedup).
  "clinic.headerMetaShort": "{rooms} rooms · {open} open",
  "clinic.2dWaitingInline": "~{n} waiting (illustrative)",
  "clinic.walkDistance": "~{meters} m · ~{minutes} min",
  "clinic.routeSummary": "From {origin} to {code}: ~{meters} m · ~{minutes} min walk",
  "clinic.viewing": "Viewing",
  "clinic.allLabel": "All",
  "clinic.allZones": "All zones",
  "clinic.allCategories": "All groups",
  "clinic.waitInline": "· wait ~{mins} min",
  "clinic.pickerNext": "Next",
  "clinic.waitPanelLineBusy": "~{n} people · long wait expected ~{mins} min",
  // Clinic batch3 P3 + shared status/sort keys (round 94; 54 new unique after dedup).
  "clinic.filterQuery": "Keyword “{q}”",
  "clinic.openOnlySr": "Show only open rooms ({n} rooms)",
  "clinic.kbHelp2d": "Keyboard: focus the map, arrow keys move, plus/minus zoom, 0 or Home for full view, f for fullscreen, / or Ctrl+K to search rooms. Double-click or double-tap to zoom at the pointer. Tab to a room then press Enter or Space to view details. The room list below can also select rooms with the keyboard.",
  "clinic.map2dDesc": "2D floor plan of hospital floor 1 with {n} rooms. Use arrow keys to move, plus/minus to zoom, Enter to select a room.",
  "clinic.pointsAria": "Point A: {a} · Point B: {b}",
  "clinic.journeySectionAria": "Journey: {title}",
  "clinic.journeyProgress": "Step {n}/{total} · Current:",
  "clinic.journeyPrevAria": "Go back to the previous journey step {title}: {code} — {name}",
  "clinic.journeyNextAria": "Go to the next journey step {title}: {code} — {name}",
  "clinic.nearestRoomsAria": "Rooms nearest to {code}",
  "clinic.relatedRoomsAria": "Rooms related to {code}",
  "clinic.viewRelatedAria": "View related room {code} — {name}",
  "clinic.routeStepsAria": "Steps from {from} to {to}",
  "clinic.filterZoneActive": "Zone: {zone}",
  "clinic.filterCategoryActive": "Group: {category}",
  "clinic.announceWalkMode": "Walk mode. Use W A S D or the buttons to move, Q E to turn, Esc for Overview. Viewing {code} — {name}.",
  "clinic.announceOverviewMode": "Overview mode.",
  "clinic.announceRoute": "From {origin} to {code}, about {meters} metres, roughly {minutes} minutes on foot.",
  "clinic.announceSelected": "Selected {code} — {name}. {status}.",
  "clinic.announceJourneyStart": "Journey started: {title}. {n} steps, about {meters} metres total.",
  "clinic.journeyNavAria": "Standard visit journey",
  "clinic.journeyStepsAria": "Steps: {title}",
  "clinic.journeyStepAria": "Step {n}: {role} — {code} {name}",
  "clinic.viewportAria": "3D viewport, floor 1.",
  "clinic.modeAriaWalk": "Walk mode: use W A S D or the on-screen buttons to move, Q E to turn, Esc for overview.",
  "clinic.modeAriaOverview": "Overview mode: drag to rotate, scroll to zoom, arrow keys to move the view.",
  "clinic.sceneDesc3d": "This is a 3D map of hospital floor 1 with {n} rooms. When the view is focused, the keyboard controls the camera (W A S D, Q E, 1/2, Home, Esc). If the browser does not support WebGL, use the room list and details panel below to select and view rooms.",
  "clinic.kbHelpWalk": "Keyboard: focus the map frame, hold Shift to run, W A S D or arrow keys to walk along the view direction, Q E or drag to turn, Esc or 1 for overview, Home for full view. The room list below can still select rooms. Tab to the Choose room cluster below the map: left/right arrows or the Previous/Next buttons change to adjacent rooms in the list, and the Go to selected room button flies to the current room then returns focus to the map frame.",
  "clinic.kbHelpOverview": "Keyboard: focus the map frame, arrow keys move the view, plus/minus zoom, Q E rotate the view, 0 or Home for full view, 1 for overview, 2 for walk mode, f for fullscreen. Note that arrow keys only move the view while the map frame is focused; when Tab reaches the Choose room cluster below the map, left/right arrows change to adjacent rooms in the list and the Go to selected room button flies to the current room. The room list below can also select rooms with the keyboard.",
  "clinic.pickerPrevAria": "Previous room: {code} — {name}",
  "clinic.pickerPrevTitle": "Previous room (left arrow while this cluster is focused)",
  "clinic.pickerCurrentAria": "Choose a room from the list, currently viewing {code} — {name}",
  "clinic.pickerNextAria": "Next room: {code} — {name}",
  "clinic.pickerNextTitle": "Next room (right arrow while this cluster is focused)",
  "clinic.pickerFlyTitle": "Fly to the selected room, then use W A S D / arrow keys to control the camera",
  "clinic.pickerHint": "Left/right arrows change to the adjacent room in the list · Home/End jump to the first/last room · Enter flies to the current room. When the map frame is focused, arrow keys still control the camera as before.",
  "clinic.roomAriaBusy": "{code} — {name}, {status}, about {n} people waiting (illustrative figures), estimated long wait ~{mins} min",
  "clinic.roomAriaWait": "{code} — {name}, {status}, about {n} people waiting (illustrative figures), estimated wait ~{mins} min",
  "clinic.roomAriaNoQueue": "{code} — {name}, {status}, no queue",
  "clinic.filterOptionSr": "{label} ({n} rooms)",
  "clinic.viewNearestAria": "View {code} — {name}, about {meters} m away, about {minutes} min walk",
  "clinic.announceViewing": "Viewing {code} — {name}.",
  "clinic.pickerFlyAria": "Fly to the current room {code} — {name} and return focus to the 3D map frame",
  "clinic.statusOpenWaiting": "Open now · ~{n} waiting",
  "clinic.statusOpenWaitingSim": "Open now · ~{n} waiting (illustrative)",
  "clinic.statusOpenEmpty": "Open now · no one waiting",
  "clinic.sortOptionRelevance": "Most relevant",
  "clinic.sortOptionCode": "Room code A-Z",
  "clinic.sortOptionWaitAsc": "Shortest wait first",
  "clinic.sortOptionWaitDesc": "Longest wait first",
  "clinic.sortOptionQueueDesc": "Most people waiting",

  // Admin console (/admin) + Doctor console (/doctor) — round 82 (Ops w1).
  "admin.subtitle": "Operations & Analytics Console",
  "admin.flowNominal": "Hospital Flow Nominal",
  "admin.flowChecking": "Checking hospital flow…",
  "admin.flowUnavailable": "Flow data unavailable",
  "admin.exportToday": "⬇ Export today (CSV)",
  "admin.doctorConsole": "Doctor Console →",
  "admin.title": "Hospital Operations Overview",
  "admin.errorBackendHint": "Ensure the backend server is running at {API_BASE_URL}.",
  "admin.errorConnect": "Unable to connect to hospital analytics service.",
  "admin.errorExport": "CSV export failed. Please try again.",
  "admin.loadingAnalytics": "Loading hospital analytics…",
  "admin.manageOpd": "Manage OPD →",
  "admin.openConsole": "Open Console →",
  "doctor.errorMetaTimeout": "Could not load departments and doctors: the request timed out.",
  "doctor.errorAvailabilityUnconfirmed": "Availability status could not be confirmed. Refreshing queue...",
  "doctor.errorAvailability": "Failed to update doctor availability.",
  "doctor.errorAvailabilityUnreachable": "Failed to update doctor availability. Backend unreachable.",
  "doctor.errorRefresh": "Could not refresh the queue. Showing last loaded patients.",
  "doctor.errorCallNext": "Could not call the next patient.",
  "doctor.errorCallNextUnreachable": "Failed to call next patient. Backend unreachable.",
  "doctor.errorUpdateStatus": "Failed to update status to {action}.",
  "doctor.subtitle": "Staff & Doctor Portal",
  "doctor.doctorAvailable": "Doctor Available",
  "doctor.doctorOnBreak": "Doctor On Break",
  "doctor.selectDepartment": "Select Department:",
  "doctor.closeBanner": "Close",
  "doctor.btnStartConsult": "▶ Patient Entered — Start Consultation",
  "doctor.btnComplete": "✓ Complete Consultation & Free Room",
  "doctor.btnSkip": "⏭ Skip Patient (No Show)",
  "doctor.btnCalling": "Calling Patient...",
  "doctor.btnCallNext": "📢 Call Next Patient",
  "doctor.btnCallNow": "Call Now",
  "doctor.btnRequeue": "Requeue",
  // Admin/doctor batch 2 (round 86, 30 keys: report priority pull-ups + admin table order).
  // Clinical dispatch terms kept in English for both locales pending hospital glossary (see report).
  "admin.alertBottlenecks": "{n} Bottleneck Alert(s)",
  "doctor.priorityEmergency": "🚨 Emergency",
  "doctor.priorityElderly": "👴 Elderly",
  "doctor.priorityPregnant": "🤰 Pregnant",
  "doctor.priorityFollowUp": "🔄 Follow-up",
  "doctor.priorityRegular": "Regular",
  "doctor.statWaiting": "Waiting Patients",
  "doctor.statWaitingHint": "In line for {dept}",
  "doctor.statPriority": "Priority Cases",
  "doctor.statPriorityHint": "Emergency / Special care",
  "admin.autoRefreshLast": "Auto-refreshing • Last: {time}",
  "admin.description": "Live patient queues, department workloads, physician capacity, and operational bottleneck detection.",
  "admin.todayLiveFlow": "📅 Today's Live Flow",
  "admin.statTotalIntake": "Total Intake",
  "admin.statTotalIntakeHint": "Registered today",
  "admin.statWaiting": "Waiting in Queue",
  "admin.statAvgWait": "~{n}m avg wait",
  "admin.statConsulting": "Consulting Now",
  "admin.statConsultingHint": "In doctor rooms",
  "admin.statCompleted": "Completed Visits",
  "admin.statCompletedHint": "Finished care",
  "admin.statPriority": "Priority / Special",
  "admin.statPriorityHint": "Emergency / Elderly",
  "admin.statPhysicians": "Physicians Active",
  "admin.statPhysiciansHint": "On duty",
  "admin.bottleneckTitle": "Operational Bottleneck Engine & Resource Suggestions",
  "admin.bottleneckDesc": "Automated operational recommendations based on active queue loads, doctor presence, and wait velocity.",
  "admin.bottleneckBadge": "Rule-Based Intelligence",
  "admin.queueLoad": "{dept} — {load_level} Queue Load",
  "admin.waitingHint": "{n} waiting (~{m}m)",
  // Admin/doctor batch 2 lô 3 (round 87, 30 keys in report §1 table order; all static).
  "admin.allNominal": "All OPDs are operating within normal queue capacities. No bottlenecks detected. Average wait times are optimal.",
  "admin.loadingDeptLoadsHint": "Loading department loads — bottleneck analysis will appear once live data arrives.",
  "admin.flowChartTitle": "Hourly Patient Arrival Velocity vs Capacity",
  "admin.flowChartDesc": "Patient registrations across OPD hours compared against peak handling capacity.",
  "admin.opdHours": "OPD Hours (08:00 - 17:00)",
  "admin.seriesPatientIntake": "Patient Intake",
  "admin.seriesCapacity": "Handling Capacity",
  "admin.loadingFlow": "Loading flow data...",
  "admin.priorityChartTitle": "Intake Priority Breakdown",
  "admin.priorityChartDesc": "Emergency vs regular hospital intake distribution.",
  "admin.noPriorityData": "No priority data",
  "admin.workloadChartTitle": "Department Workload Comparison",
  "admin.workloadChartDesc": "Active waiting queues versus completed consultations per OPD department.",
  "admin.loadingWorkload": "Loading department comparison...",
  "admin.matrixTitle": "Live Department Queue Matrix & Doctor Availability",
  "admin.matrixDesc": "Granular metrics for each outpatient department, current serving tokens, and status.",
  "admin.colDoctor": "Attending Doctor",
  "admin.colRoom": "Room",
  "admin.colWaiting": "Waiting",
  "admin.colNowServing": "Now Serving",
  "admin.colEstWait": "Est. Wait",
  "admin.colLoadLevel": "Load Level",
  "admin.colAction": "Action",
  "admin.loadingDeptLoads": "Loading department loads…",
  "admin.noDeptLoads": "No department load data yet.",
  "admin.onBreakBadge": "Break",
  "admin.unitPatients": "patients",
  "admin.noWait": "No wait",
  "admin.histTitle": "Historical Hospital Dataset",
  "admin.histDesc": "Imported completed visits, weekly service load and the staff roster. Reported separately from today's live queue.",
  // Admin/doctor batch 2 lô 4 (round 89, 30 keys in report §1 table order).
  // Service labels kept in English for both locales (hospital naming/glossary).
  "admin.histBadge": "Demo import",
  "admin.histVisits": "Historical Visits",
  "admin.histVisitsHint": "{weeks} weeks · {services} services",
  "admin.histAvgStay": "Avg. Length of Stay",
  "admin.histAvgStayHint": "Arrival to departure",
  "admin.histSatisfaction": "Avg. Patient Satisfaction",
  "admin.histSatisfactionHint": "Across imported visits",
  "admin.histStaff": "Staff Roster",
  "admin.histStaffHint": "{shifts} weekly shifts imported",
  "admin.demandChartTitle": "Weekly Demand vs Admissions",
  "admin.demandChartDesc": "Summed across the four services for all 52 imported weeks.",
  "admin.seriesRequested": "Patients Requested",
  "admin.seriesAdmitted": "Patients Admitted",
  "admin.seriesRefused": "Patients Refused",
  "admin.servicePerfTitle": "Service Performance",
  "admin.servicePerfDesc": "Visits, stay length, satisfaction and roster attendance per service.",
  "admin.colService": "Service",
  "admin.colVisits": "Visits",
  "admin.colAvgStay": "Avg Stay",
  "admin.colSatisfaction": "Satisfaction",
  "admin.colStaff": "Staff",
  "admin.colAttendance": "Attendance",
  "admin.noServices": "No historical services imported.",
  "admin.serviceEmergency": "Emergency",
  "admin.serviceSurgery": "Surgery",
  "admin.serviceGeneralMedicine": "General Medicine Ward",
  "admin.serviceIcu": "Intensive Care Unit",
  "admin.rosterTitle": "Roster Attendance",
  "admin.rosterDesc": "Highest attendance across the imported 52-week schedule.",
  "admin.noAttendance": "No staff attendance imported.",
  // Admin/doctor batch 2 lô 5 (round 90, 30 keys: admin quality/histEmpty + doctor table order).
  "admin.qualityTitle": "Import Quality Report",
  "admin.qualitySummary": "Read {rows} schedule rows; {accepted} matched to the roster and {rejected} rejected because {n} names are not on it. {n} matched names had conflicting role/service values, resolved in the roster's favour.",
  "admin.qualityMissing": "The importer did not leave a quality report for this dataset.",
  "admin.qualitySeeded": "{n} dataset visits were also seeded as today's waiting tokens so the live screens stay populated. Historical rows never affect today's counters.",
  "admin.histEmpty": "No historical dataset imported yet. Run {code} inside {dir} to load the CSVs.",
  "doctor.fallbackDoctor": "Attending Specialist",
  "doctor.fallbackRoom": "OPD Room",
  "doctor.availabilitySet": "{name} status set to {status}. Public OPD updated!",
  "doctor.statusAvailable": "Available",
  "doctor.statusOnBreak": "On Break",
  "doctor.announceCalling": "Calling the next patient.",
  "doctor.noWaiting": "No patients currently waiting in this department.",
  "doctor.msgCalled": "Token #{n} ({name}) has been called to {room}.",
  "doctor.confirmSkip": "Skip this patient (no-show)?",
  "doctor.confirmComplete": "Mark consultation completed?",
  "doctor.msgConsultStarted": "Consultation started with",
  "doctor.msgCompleted": "Consultation finished for",
  "doctor.msgSkipped": "Marked as skipped for",
  "doctor.msgCalledSpecific": "Called specific patient",
  "doctor.msgRequeued": "Returned to the waiting queue:",
  "doctor.msgTokenResult": "{label} Token #{n} ({name}).",
  "doctor.liveRefreshed": "Live (Refreshed {time})",
  "doctor.statServing": "Currently Serving",
  "doctor.none": "None",
  "doctor.waitingToCall": "Waiting to call",
  "doctor.statTreated": "Treated Today",
  "doctor.statTreatedHint": "Completed visits",
  "doctor.activeConsultation": "Active Consultation",
  "doctor.currentlyInRoom": "Currently In Room",
  "doctor.tokenNumber": "Token Number",
  // Admin/doctor batch 2 lô 6 (round 91, final 18 keys in report §2 table order).
  // Priority dispatch rules kept in English for both locales (clinical glossary).
  "doctor.ageMobile": "Age: {age} • Mobile: +91 {phone}",
  "doctor.symptomsLabel": "Reason For Visit / Reported Symptoms",
  "doctor.noSymptoms": "No specific symptoms reported during registration.",
  "doctor.roomEmptyTitle": "Consultation Room Empty",
  "doctor.roomEmptyDesc": "No patient is currently called. Click below to call the next eligible patient according to priority.",
  "doctor.dispatchTitle": "Priority Dispatch",
  "doctor.dispatchDesc": "Auto-selects Emergency → Elderly → Pregnant → Follow-up → Regular",
  "doctor.waitingCount": "{n} waiting",
  "doctor.tabWaiting": "Waiting Queue ({n})",
  "doctor.tabResolved": "Resolved Today ({n})",
  "doctor.loadingQueue": "Loading queue records...",
  "doctor.queueClearTitle": "Queue is Clear",
  "doctor.queueClearDesc": "There are no patients waiting in {dept}.",
  "doctor.tokenPrefix": "Token #{n}",
  "doctor.ageShort": "({age}y)",
  "doctor.noTreated": "No patients treated yet today.",
  "doctor.historyMeta": "Phone: +91 {phone} • Priority: {priority}",
  "doctor.requeueTitle": "Return this patient to the waiting queue",

  // New routes P1 batch 1 (v98, 24 keys): shared nav + journey + reception part 1.
  "rooms.navReception": "Reception desk ↗",
  "rooms.navTwin": "Coordination map ↗",
  "rooms.navDoctorRoom": "Doctor room ↗",
  "rooms.loadingRooms": "Loading rooms…",
  "rooms.kicker": "Admin · dispatch setup",
  "rooms.title": "Rooms & shifts",
  "journey.kicker": "Patient visit",
  "journey.title": "Room and visit history",
  "journey.signedIn": "Signed in: {who}",
  "journey.showJourney": "Show journey",
  "journey.errorLoad": "Could not load this journey.",
  "journey.errorVisitId": "Enter a positive visit id (printed on your token).",
  "journey.errorNotFound": "We could not find that visit id. Check the number printed on your token.",
  "journey.errorForbidden": "Sign in with the mobile number used for this visit to see it.",
  "journey.atRoom": "Assigned room: {code}",
  "journey.noRoom": "No room assigned yet",
  "journey.tokenHeader": "Token #{token} · {name}",
  "journey.roomHistory": "Room history",
  "reception.kicker": "Reception dispatch",
  "reception.title": "Reception desk",
  "reception.issued": "Token #{token} issued for {name} — awaiting room assignment.",
  "reception.errorIssue": "Could not issue this token.",
  "reception.sentTo": "Token #{token} sent to {code}.",
  "reception.errorAssign": "Assignment failed.",
  "reception.cancelConfirm": "Cancel token #{token} for {name}?",
  "reception.cancelled": "Token #{token} cancelled.",
  // New routes P1 batch 2 (v98, 24 keys): reception part 2 + twin + roomShifts part 1.
  "reception.errorCancel": "Cancel failed.",
  "reception.transferring": "Transferring token #{token} — pick the destination room below.",
  "reception.moved": "Token #{token} moved {from} → {to}.",
  "reception.errorTransfer": "Transfer failed.",
  "reception.issueToken": "Issue a token",
  "reception.working": "Working…",
  "reception.issueButton": "Issue token",
  "reception.loadingQueue": "Loading reception queue…",
  "reception.moveHere": "Move here",
  "reception.sendHere": "Send here",
  "reception.errorRoomQueues": "Could not load room queues.",
  "reception.awaitingTitle": "Awaiting assignment ({n})",
  "twin.kicker": "Coordination twin · UC08",
  "twin.title": "Live room load",
  "twin.streaming": "Streaming",
  "twin.polling": "Polling",
  "twin.loading": "Loading live snapshot…",
  "twin.errorLoad": "Could not load the coordination snapshot.",
  "twin.accepting": "Accepting new visits",
  "twin.notAccepting": "Not accepting new visits right now",
  "roomShifts.errorLoad": "Could not load rooms.",
  "roomShifts.created": "Room {code} created.",
  "roomShifts.errorCreate": "Could not create the room.",
  "roomShifts.shiftOpened": "Shift #{id} opened. Check in to make the room eligible.",
  // New routes P1 batch 3 (v98, 24 keys): roomShifts part 2 + doctorRoom.
  "roomShifts.errorOpenShift": "Could not open this shift.",
  "roomShifts.checkedIn": "Shift #{id} checked in — room is ready.",
  "roomShifts.errorCheckIn": "Could not check in this shift.",
  "roomShifts.heading": "Dispatch rooms & shifts",
  "roomShifts.createTitle": "Create a room",
  "roomShifts.openShiftTitle": "Open a shift",
  "roomShifts.createButton": "Create room",
  "roomShifts.openButton": "Open shift",
  "roomShifts.checkInLatest": "Check in latest shift",
  "doctorRoom.errorLoad": "Could not load this room.",
  "doctorRoom.stepCreated": "Clinical step #{id} created.",
  "doctorRoom.errorCreateStep": "Could not create clinical step.",
  "doctorRoom.stepCompleted": "Clinical step #{id} completed.",
  "doctorRoom.errorCompleteStep": "Could not complete clinical step.",
  "doctorRoom.tokenNow": "Token #{token} is now {status}.",
  "doctorRoom.errorUpdate": "Could not update this visit.",
  "doctorRoom.kicker": "Doctor room · UC03",
  "doctorRoom.title": "Room console",
  "doctorRoom.startConsult": "Start consultation",
  "doctorRoom.completeFree": "Complete & free room",
  "doctorRoom.skip": "Skip",
  "doctorRoom.completeStep": "Complete step",
  "doctorRoom.addLabOrder": "Add lab order",
  "doctorRoom.loadingQueue": "Loading room queue…",
  "language.label": "Language",
  "language.switchTo": "Switch language to {language}",
  "common.dismiss": "Dismiss",
  "common.confirm": "Confirm",
  "common.cancelAction": "Cancel",
  "rooms.recommended": "recommended",
  "rooms.status.ready": "ready",
  "rooms.status.busy": "busy",
  "rooms.status.called": "called",
  "rooms.status.paused": "paused",
  "rooms.status.unconfirmed": "unconfirmed",
  "rooms.status.closed": "closed",
  "journey.visitIdLabel": "Visit ID",
  "journey.visitIdPlaceholder": "e.g. 42",
  "journey.otpHint": "Enter the visit ID on your slip, not the token number. Verify with the phone number used at reception.",
  "journey.emptyPrompt": "Enter a visit id above, or open a link like /journey?visit=42 from reception.",
  "journey.statusLine": "Status: {status} · entered {time}",
  "journey.refreshed": "· refreshed {time}",
  "journey.roomHistoryEmpty": "No room assignments recorded.",
  "journey.from": "· from {time}",
  "journey.until": "· until {time}",
  "journey.milestones": "Milestones",
  "journey.milestonesEmpty": "No call/consult events yet.",
  "reception.liveRefreshed": "Live (refreshed {time})",
  "reception.suggestionBanner": "Suggestion: move a waiting visit from {source} to {target} (~{mins} min saved). Pick the visit in \"Transfer a waiting visit\" below, then confirm with \"Move here\" on {target}.",
  "reception.issueHint": "New visits start as awaiting assignment. Picking a room sends the patient there.",
  "reception.patientName": "Patient name",
  "reception.phoneLabel": "Phone (10 digits)",
  "reception.phoneTitle": "Phone must be exactly 10 digits",
  "reception.awaitingHint": "Select a visit, then choose a room on the right. Rooms are ranked by estimated wait.",
  "reception.serviceFilterAria": "Service filter",
  "reception.awaitingEmpty": "Nobody is waiting for a room right now.",
  "reception.visitMeta": "{priority} · entered {time}",
  "reception.chooseDestRoom": "Choose destination room",
  "reception.chooseRoom": "Choose a room",
  "reception.forToken": "For token #{token} ({name}).",
  "reception.selectVisitFirst": "Select an awaiting visit above first.",
  "reception.recommendedNow": "Recommended now: {code}.",
  "reception.noRooms": "No rooms configured yet. An admin can create rooms and open shifts.",
  "reception.roomMeta": "{name} · {n} waiting · ~{mins} min",
  "reception.notReady": "not ready (shift / service / check-in)",
  "reception.eligibleRooms": "Eligible rooms: {n}",
  "reception.suggestedTransfers": "Suggested transfers",
  "reception.suggestedHint": "Advisory only — nothing moves automatically. Suggestions pair a loaded room with a ready room that would lower the estimated wait for the same service.",
  "reception.loadingSuggestions": "Loading suggestions…",
  "reception.noSuggestion": "No transfer is worth suggesting right now.",
  "reception.suggestionLine": "{source} ({n} waiting, ~{mins} min) → {target} ({tN} waiting, ~{tMins} min) · saves ~{saved} min",
  "reception.useSuggestion": "Use this suggestion",
  "reception.transferWaitingTitle": "Transfer a waiting visit",
  "reception.transferWaitingHint": "Only visits still waiting (not yet called) can move. The token number and entry time stay the same. Current waiting visits are listed per room below.",
  "reception.noWaitingAnywhere": "No waiting visits in any room right now.",
  "reception.roomWaitingHeader": "{code} · {n} waiting",
  "reception.transferAction": "Transfer…",
  "twin.updated": "· updated {time}",
  "twin.snapshot": "Snapshot {time}",
  "twin.recommendedPrefix": "· recommended:",
  "twin.empty": "No dispatch rooms yet. Create rooms and open checked-in shifts to see load here.",
  "twin.version": "Version",
  "twin.signalLabel": "Signal: {state}",
  "twin.signalNone": "no signal yet",
  "twin.signalAgo": "{n}s ago",
  "twin.signalAgoMin": "{n} min ago",
  "twin.signalFresh": "fresh ({age})",
  "twin.signalJustNow": "just now",
  "twin.signalStale": "stale ({age})",
  "twin.medianConsult": "· median consult {n} min",
  "twin.calling": "· calling #{n}",
  "twin.consulting": "· consulting #{n}",
  "twin.shiftOpen": "Shift open",
  "twin.shiftClosed": "Shift closed",
  "twin.checkInYes": "check-in yes",
  "twin.checkInNo": "check-in no",
  "twin.avgPerVisit": "avg {n} min/visit",
  "twin.lastAssigned": "· last assigned {time}",
  "roomShifts.intro": "Rooms here are logical dispatch rooms (P101, P102, …). Overlapping shift windows on the same room are rejected by the server.",
  "roomShifts.roomCode": "Room code",
  "roomShifts.roomName": "Room name",
  "roomShifts.avgMinutes": "Avg minutes / visit",
  "roomShifts.createFirst": "Create a room first, then open its shift.",
  "roomShifts.staffOnDuty": "Staff on duty",
  "roomShifts.opensAt": "Opens at",
  "roomShifts.closesAt": "Closes at",
  "roomShifts.acceptingNew": "Accepting new visits in this shift",
  "roomShifts.latestChecked": "Latest: shift #{id} for room #{room} · {staff} · checked in",
  "roomShifts.latestNotChecked": "Latest: shift #{id} for room #{room} · {staff} · not checked in yet",
  "doctorRoom.liveRefreshed": "Live (refreshed {time})",
  "doctorRoom.myRoom": "My room",
  "doctorRoom.selectRoom": "Select a room…",
  "doctorRoom.roomOption": "{code} — {name} ({status}, {n} waiting)",
  "doctorRoom.noRooms": "No dispatch rooms configured yet.",
  "doctorRoom.inRoomNow": "In this room now",
  "doctorRoom.tokenHeading": "Token #{token}",
  "doctorRoom.clinicalSteps": "Clinical steps",
  "doctorRoom.clinicalHint": "Orders must be completed before the visit can complete.",
  "doctorRoom.stepPending": "pending",
  "doctorRoom.by": "· by {who}",
  "doctorRoom.notePlaceholder": "Note (optional)",
  "doctorRoom.pickRoomFirst": "Pick your room above to see who is here.",
  "doctorRoom.noActive": "No patient is called or consulting in this room right now.",
  "doctorRoom.waitingTitle": "Waiting in this room ({n})",
  "doctorRoom.waitingHint": "Only one visit can be called at a time per room — the server blocks a second call while one is active.",
  "doctorRoom.waitingEmpty": "Nobody is waiting in this room.",

  // Landing page + shared portal cards (home and /sections).
  "landing.kicker": "Live OPD wait times",
  "landing.title": "Know the queue before you go.",
  "landing.subtitle":
    "See live OPD waits, get a digital token on your phone, and arrive when it is your turn.",
  "landing.primaryCta": "Get my token",
  "landing.secondaryCta": "Compare all four portals",
  "landing.howTitle": "How it works",
  "landing.step1.title": "Check the live board",
  "landing.step1.body":
    "See which departments are open and how many patients are waiting.",
  "landing.step2.title": "Verify with an email code",
  "landing.step2.body": "Enter your phone number and linked email to receive a one-time code. If not linked, use a backup method first.",
  "landing.step3.title": "Follow your token",
  "landing.step3.body":
    "Track your position and walk in when your number is near.",
  "landing.liveBoardLink": "Wait times",
  "portals.title": "Open your portal",
  "portals.patient.oneLine": "Book a token and track your place",
  "portals.staff.oneLine": "Run today's OPD queue",
  "portals.hospital.oneLine": "Set up departments and OPD hours",
  "portals.admin.oneLine": "Watch flow and bottlenecks",
  "live.lastUpdated": "Last updated {time}",
  "live.staleChip": "Older data",
  "live.recovered": "Live again, updated {time}",
} as const;

export type TranslationKey = keyof typeof en;

const vi: Record<TranslationKey, string> = { ...viCore, ...viClinic };
type Dictionary = Record<TranslationKey, string>;
// Keep the SSR default and local hospital language immediately available.
const loaders = {
  hi: () => import("./hi").then(m => m.hi),
  es: () => import("./es").then(m => m.es),
  fr: () => import("./fr").then(m => m.fr),
  zh: () => import("./zh").then(m => m.zh),
};
export const patientEmailOnly = process.env.NEXT_PUBLIC_EMAIL_ONLY === "true";

const emailEntry = {
  en: { hint: "Enter your email address to receive a one-time sign-in code.", verified: "Email verified", subtitle: "See live OPD waits, get a digital token, and arrive when it is your turn." },
  vi: { hint: "Chỉ cần nhập email để nhận mã OTP đăng nhập.", verified: "Đã xác minh email", subtitle: "Xem thời gian chờ khám ngoại trú theo thời gian thực, lấy số trực tuyến và đến khám khi tới lượt." },
  es: { hint: "Introduce tu correo electrónico para recibir un código de acceso de un solo uso.", verified: "Correo verificado", subtitle: "Consulte la espera en tiempo real, obtenga un turno digital y acuda cuando le toque." },
  fr: { hint: "Saisissez votre adresse e-mail pour recevoir un code de connexion à usage unique.", verified: "Adresse e-mail vérifiée", subtitle: "Consultez l’attente en direct, obtenez un ticket numérique et venez quand c’est votre tour." },
  zh: { hint: "只需输入邮箱地址即可接收一次性登录验证码。", verified: "邮箱已验证", subtitle: "实时查看候诊情况，领取电子号单，快轮到您时再到院。" },
  hi: { hint: "साइन इन के लिए अपना ईमेल पता दर्ज करें। आपको एक बार इस्तेमाल होने वाला कोड मिलेगा।", verified: "ईमेल सत्यापित है", subtitle: "लाइव OPD प्रतीक्षा देखें, डिजिटल टोकन लें और अपनी बारी पर पहुँचें।" },
};

function entryDictionary(locale: Locale, dictionary: Dictionary): Dictionary {
  if (!patientEmailOnly) return dictionary;
  const { hint, verified, subtitle } = emailEntry[locale];
  return {
    ...dictionary,
    "landing.subtitle": subtitle,
    "landing.step2.body": hint,
    "login.patientHint": hint,
    "verify.changeNumber": ({ vi: "Đổi email", en: "Change email", es: "Cambiar correo", fr: "Changer d’adresse", hi: "ईमेल बदलें", zh: "更换邮箱" })[locale],
    "login.patientSignedIn": verified,
    "sections.patientSignedIn": verified,
    "login.patientSecurity": dictionary["sections.patient.criterion2"],
  };
}

const dictionaries: Partial<Record<Locale, Dictionary>> = {
  en: entryDictionary("en", en), vi: entryDictionary("vi", vi),
};
export { translate } from "./translate-all";

export const DEPARTMENT_KEYS: Record<string, TranslationKey> = {
  general: "dept.general",
  dental: "dept.dental",
  cardiology: "dept.cardiology",
  gastro: "dept.gastro",
  orthopedics: "dept.orthopedics",
  neurology: "dept.neurology",
  emergency: "dept.emergency",
  surgery: "dept.surgery",
  general_medicine: "dept.general_medicine",
  icu: "dept.icu",
};

export const VISIT_STATUS_KEYS: Record<string, TranslationKey> = {
  awaiting_assignment: "status.awaitingRoom",
  absent: "status.absent",
  waiting: "status.waiting",
  called: "status.called",
  consulting: "status.consulting",
  completed: "status.completed",
  skipped: "status.skipped",
  cancelled: "status.cancelled",
};

export const PRIORITY_KEYS: Record<string, TranslationKey> = {
  regular: "priority.regular",
  emergency: "priority.emergency",
  elderly: "priority.elderly",
  pregnant: "priority.pregnant",
  follow_up: "priority.follow_up",
};

type Interpolations = Record<string, string | number>;

/**
 * Resolves a template through own properties only, so inherited names such as
 * `toString` or `__proto__` can never return a non-string from the dictionary.
 * Falls back to English, then to the key itself.
 */
function resolveTemplate(dictionary: Dictionary, key: TranslationKey): string {
  for (const dict of [dictionary, en]) {
    if (Object.prototype.hasOwnProperty.call(dict, key)) {
      const value = dict[key];
      if (typeof value === "string") return value;
    }
  }
  return typeof key === "string" ? key : String(key);
}

export function formatMessage(
  dictionary: Dictionary | "en" | "vi",
  key: TranslationKey,
  vars?: Interpolations
): string {
  const template = resolveTemplate(typeof dictionary === "string" ? dictionaries[dictionary]! : dictionary, key);

  if (!vars) return template;

  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    if (!(name in vars)) return match;
    const value = vars[name];
    return value === undefined || value === null ? "" : String(value);
  });
}

type I18nValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey, vars?: Interpolations) => string;
};

const I18nContext = createContext<I18nValue | null>(null);

/** Reads the persisted locale; falls back to the in-memory value when storage is unavailable. */
function readStoredLocale(): Locale {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored && (LOCALES as readonly string[]).includes(stored)) {
      return stored as Locale;
    }
  } catch {
    // localStorage can throw in private modes; the in-memory value still applies.
  }
  return memoryLocale;
}

function subscribeLocale(onStoreChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    // Other tabs may write unrelated keys; only the locale key changes the snapshot.
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    memoryLocale = "en";
    onStoreChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(LOCALE_CHANGED_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(LOCALE_CHANGED_EVENT, onStoreChange);
  };
}

/**
 * Client provider. Renders in English on the server and during hydration,
 * then switches to the persisted locale via useSyncExternalStore so the first
 * client render matches the server HTML exactly.
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const requested = useSyncExternalStore<Locale>(
    subscribeLocale,
    readStoredLocale,
    () => "en"
  );

  // Commit the whole locale at once. A slow older import must never override a
  // newer selection, and a failed download must not blank the current screen.
  const [locale, setReadyLocale] = useState<Locale>("en");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      if (requested !== "en" && requested !== "vi" && !dictionaries[requested]) {
        dictionaries[requested] = entryDictionary(requested, await loaders[requested]());
      }
      if (active) setReadyLocale(requested);
    }
    const reconnect = () => setRetry(count => count + 1);
    void load().catch(() => {
      if (active) window.addEventListener("online", reconnect, { once: true });
    });
    return () => {
      active = false;
      window.removeEventListener("online", reconnect);
    };
  }, [requested, retry]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    // Runtime callers can pass anything; a foreign value would poison memoryLocale
    // and make readStoredLocale return a locale with no dictionary.
    if (!(LOCALES as readonly string[]).includes(next)) return;
    if (next === requested) {
      if (next !== locale) setRetry(count => count + 1);
      return;
    }
    memoryLocale = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage can be unavailable in private modes; language still switches.
    }
    window.dispatchEvent(new Event(LOCALE_CHANGED_EVENT));
  }, [requested, locale]);

  const value = useMemo<I18nValue>(
    () => ({
      locale,
      setLocale,
      t: (key, vars) => formatMessage(dictionaries[locale] ?? en, key, vars),
    }),
    [locale, setLocale]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const context = useContext(I18nContext);

  if (!context) {
    // Allows components to render outside the provider (e.g. in tests).
    return {
      locale: "en",
      setLocale: () => {},
      t: (key, vars) => formatMessage("en", key, vars),
    };
  }

  return context;
}
