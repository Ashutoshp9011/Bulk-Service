# Mobile dependency security notes

The SDK 57 patch updates and compatible transitive security updates are applied. `npm audit` reports 11 remaining findings: 6 moderate and 5 high, with no critical findings.

| Affected packages and dependency path | Severity | App or tooling | Status |
| --- | --- | --- | --- |
| `expo@57.0.34` → `@expo/fingerprint@0.20.17` → `minimatch@10.2.6` | Moderate (`expo`, `@expo/fingerprint`, `minimatch`) | Build tooling only; the affected fingerprint path is used by Expo tooling and is not imported by app source | npm's suggested fix downgrades Expo to `52.0.49`; not applied because it leaves SDK 57. |
| `expo-router@57.0.32` → `query-string@7.1.3` → `decode-uri-component@0.2.2` | High (`expo-router`, `query-string`, `decode-uri-component`) | App-shipped; the app uses Expo Router for navigation and route parameters | npm's suggested fix upgrades Expo Router to `58.1.2`; not applied because it leaves SDK 57. |
| `lucide-react-native@1.45.0` → `react-native-svg@15.15.4` → `css-select@5.2.2` → `css-what@6.2.2` and `domutils@3.2.2` | High (`css-select`, `domutils`); moderate (`lucide-react-native`, `react-native-svg`, `css-what`) | App-shipped dependency chain; screens use Lucide icons backed by React Native SVG | No fix is available from npm audit. |

No forced updates were used. The remaining Expo Router issue was not resolved by moving to SDK 58, and the Expo fingerprint issue was not resolved by downgrading the SDK.
