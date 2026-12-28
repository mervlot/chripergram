import { Link } from 'react-router-dom';
import { LEGAL } from '../../lib/legal';
import { Callout, LegalLayout, Mail, Section, UL } from './LegalLayout';

export function CommunityGuidelines() {
  return (
    <LegalLayout title="Community Guidelines">
      <p>
        These guidelines explain how we expect people to treat one another on {LEGAL.appName}. They supplement the{' '}
        <Link to="/terms" className="text-brand hover:underline">Terms of Service</Link> and{' '}
        <Link to="/acceptable-use" className="text-brand hover:underline">Acceptable Use &amp; Copyright Policy</Link>.
      </p>

      <Section title="Keep people safe">
        <UL
          items={[
            'Do not threaten, encourage or coordinate violence, or target people with sustained harassment, stalking or intimidation.',
            'Do not publish someone else’s private information, intimate images or sexual content without consent.',
            'Do not sexualise, exploit, groom or endanger minors. Report suspected child exploitation to us and the appropriate authorities.',
            'Do not encourage self-harm, suicide, dangerous challenges or harm to another person.',
            'Do not impersonate a person or organisation, deceive people for money or access, or use the service to phish or scam.',
          ]}
        />
      </Section>

      <Section title="Respect people and their rights">
        <UL
          items={[
            'Do not attack or dehumanise people based on protected or personal characteristics, or encourage discrimination or violence against them.',
            'Do not share copyrighted, trademarked or confidential material unless you have permission or another lawful basis.',
            'Do not post manipulated media in a way intended to deceive, defraud or cause serious harm.',
            'Respect blocks, privacy settings and community boundaries. Do not evade a block or suspension with another account.',
          ]}
        />
      </Section>

      <Section title="Use the service honestly">
        <UL
          items={[
            'Do not spam, send unsolicited bulk messages, artificially inflate engagement or coordinate deceptive activity.',
            'Do not scrape or collect personal information at scale, or use bots or automation to disrupt the service.',
            'Do not upload malware, exploit vulnerabilities, bypass access controls or interfere with other users’ accounts.',
            'Clearly distinguish opinion, parody and unverified claims from facts when confusion could cause material harm.',
          ]}
        />
      </Section>

      <Section title="Public posts, messages and reporting">
        <p>
          Public posts can be copied, shared, indexed or saved by others. Deleting a post cannot remove copies outside our control. Direct messages are not
          end-to-end encrypted; only message people you trust. Use in-app controls to block or mute accounts. Report suspected violations by emailing{' '}
          <Mail to={LEGAL.supportEmail} /> with links and enough context for us to review them safely.
        </p>
      </Section>

      <Section title="How we enforce these rules">
        <p>
          We review reports and other signals, and may remove or limit content, restrict features, suspend accounts, or preserve and disclose information
          when legally required or necessary to address an imminent safety risk. We consider the severity, context, history and risk of harm. Where
          appropriate and lawful, we will explain significant action and provide a way to appeal by contacting <Mail to={LEGAL.supportEmail} />.
        </p>
        <Callout>
          Do not use the report process to threaten, harass or knowingly submit false claims about another person.
        </Callout>
      </Section>

      <Section title="Related policies">
        <p>
          Read our <Link to="/privacy" className="text-brand hover:underline">Privacy Policy</Link>,{' '}
          <Link to="/cookies" className="text-brand hover:underline">Cookies &amp; Storage notice</Link>, and{' '}
          <Link to="/acceptable-use" className="text-brand hover:underline">copyright and acceptable-use rules</Link>.
        </p>
      </Section>
    </LegalLayout>
  );
}
