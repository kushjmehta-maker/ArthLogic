# Phase 12 — Mobile app (React Native)

Build the iOS + Android app at `frontend/mobile/` reusing the existing
backend and component library.

## Tech
- React Native (latest LTS) + TypeScript strict.
- Expo (managed workflow first; eject only if needed).
- React Navigation (stack + bottom tabs).
- React Query, Zustand — same patterns as web.
- Reanimated for tasteful (but minimal) motion.
- expo-secure-store for token storage; biometrics via expo-local-authentication.
- expo-notifications for push.
- Sentry RN.

## Scope (parity with web v1, prioritised)
1. Auth (login, MFA, biometric unlock).
2. Onboarding (profile, risk, broker connect via in-app browser, strategy).
3. Dashboard.
4. Strategies list + detail + deploy.
5. Portfolio + positions + holdings.
6. Orders list + detail (state-machine timeline).
7. Manual trade tickets (equity + F&O).
8. Notifications inbox + push.
9. Account settings, MFA, devices, kill switch.

Defer: admin/compliance console, complex backtests, marketing pages
(those stay web).

## Implementation rules
- Code shared with web where pragmatic via a `frontend/shared/`
  package (types, hooks, validation schemas, API client). Keep RN-
  specific UI separate.
- Theme tokens shared with web (Tailwind colours).
- Offline tolerance: read-only screens cache last successful fetch;
  trade actions disabled when offline (with banner).

## Critical UX
- Biometric unlock for app open (configurable).
- Kill switch reachable from a long-press on the app icon (iOS Shortcuts
  intent; Android quick tile).
- Push notifications:
  - trade fill, rejected, kill switch, margin warning.
  - "Daily P&L digest" 07:30 IST.
  - quiet hours respected.
- Compliance footers and disclaimers on strategy pages.

## Security
- Tokens in secure store only.
- Cert pinning via expo-network or react-native-cert-pinner.
- Jailbreak / root detection — warn, not block.
- App-Transport-Security strict.

## Distribution
- iOS: App Store + TestFlight.
- Android: Play Store + closed test track.
- App Store listing copy + privacy nutrition labels.
- Privacy policy URL pointing to web /legal/privacy.

## Tests
- Detox or Maestro E2E on key flows.
- Snapshot tests for theming.
- Accessibility checks via @react-native-aria.

## Acceptance
- Two parallel builds (iOS + Android) running on real devices in
  staging.
- Push notifications working through APNs (sandbox) and FCM.
- Biometric unlock works.
- An automated trade roundtrip is observable in mobile dashboard
  within 5s of broker postback.

## Output
- PHASE_LOG.md with TestFlight / Play closed-track links and
  performance numbers (cold start time, JS bundle size).

## End of phased build.
