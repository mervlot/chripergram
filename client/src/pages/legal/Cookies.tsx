import { Link } from 'react-router-dom';
import { LEGAL } from '../../lib/legal';
import { LegalLayout, Mail, Section, UL } from './LegalLayout';

export function Cookies() {
  return (
    <LegalLayout title="Cookies & Local Storage">
      <p>
        {LEGAL.appName} uses a small amount of browser storage to sign you in, remember preferences and provide app features. We do <b>not</b> use
        advertising cookies or cross-site behavioural tracking. Whether a particular storage item requires consent depends on your location and applicable law.
      </p>
      <Section title="What we store">
        <UL
          items={[
            <><b>refreshToken cookie</b> — HttpOnly, Secure (on HTTPS), keeps you signed in on this device; expires within one day and is rotated on use. Deleted when you sign out.</>,
            <><b>Local storage</b> — theme, language, sound, game-tracking and device preferences on your device. These values are used by the app and are not sent to advertisers.</>,
            <><b>Session storage</b> — temporary scroll positions for navigation and refresh.</>,
            <><b>Service worker cache</b> — caches app resources to improve repeat loading. Some cached resources may remain until the browser clears them or the app updates; core account features still require a network connection.</>,
            <><b>Push notifications</b> — if you enable them, your browser/device may store a push subscription so notifications can be delivered. You can disable permission in browser or device settings.</>,
          ]}
        />
      </Section>
      <Section title="Third parties">
        <p>
          If you click “Continue with Google”, Google may set its own cookies on its own pages under Google’s policies. Media you upload may be served from our
          media provider’s domain.
        </p>
      </Section>
      <Section title="Your control">
        <p>
          You can clear cookies and site data in your browser at any time; you will simply be signed out. More in the{' '}
          <Link to="/privacy" className="text-brand hover:underline">Privacy Policy</Link>. Questions: <Mail to={LEGAL.privacyEmail} />.
        </p>
      </Section>
      <Section title="Managing storage">
        <p>
          Use your browser’s site settings to view or clear cookies, local/session storage, cached files and notification permissions. Clearing site data
          may sign you out, reset preferences, or require you to enable notifications again. Settings names vary by browser.
        </p>
      </Section>
    </LegalLayout>
  );
}
