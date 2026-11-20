import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/ui/page-head";
import { SiteFooter } from "@/components/site/footer";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "How CORTEX collects, uses and protects account, profile, community and event information.",
};

const updated = "3 November 2026";

export default function PrivacyPolicyPage() {
  return <>
    <PageHead eyebrow="Your information" title="Privacy policy">Last updated {updated}. This policy explains how the CORTEX website handles information you provide and technical information needed to run the service.</PageHead>
    <article className="container legal-page">
      <section><h2>Who operates this site</h2><p>CORTEX is a college-wide student community at Dronacharya College of Engineering, Gurugram University. It welcomes interested students from every branch. For privacy questions or requests, contact <a className="link" href="mailto:thecortex.aiml26@gmail.com">the CORTEX team</a>.</p></section>
      <section><h2>Information we collect</h2><p>Depending on how you use the site, CORTEX may process:</p><ul>
        <li>Account details such as your name, email address and password hash.</li>
        <li>Profile details you choose to add, such as your branch, academic year, biography, skills, interests, links and profile image.</li>
        <li>Membership application answers and the status of your application.</li>
        <li>Content and activity you submit, including articles, comments, votes, reports, team requests, challenge submissions and event registrations.</li>
        <li>Necessary security and service records, such as session information, sign-in time, and audit events for administrative actions.</li>
      </ul><p>Event registration information is used to administer the event. The registration form explains this and asks for your consent before submission.</p></section>
      <section><h2>How we use information</h2><p>We use information to create and secure accounts, operate profiles and community features, review membership applications, administer events, respond to support requests, send service emails, prevent abuse and maintain the website.</p></section>
      <section><h2>Cookies and analytics</h2><p>The site uses an essential session cookie to keep you signed in and browser storage to remember your display preferences and cookie choice. These are separate from optional analytics.</p><p>If Google Analytics is configured, its scripts and analytics storage are enabled only after you choose “Accept analytics.” Choosing “Reject optional” prevents the analytics scripts from loading. You can change your choice using “Cookie settings” in the footer. We do not use analytics consent to enable advertising personalization.</p></section>
      <section><h2>Service providers and sharing</h2><p>Information is processed by providers needed to run the service, including the website host, database host and email delivery provider. They process information to provide those services. CORTEX does not sell personal information. We may disclose information where required by law or where needed to protect the site, its users or the society.</p></section>
      <section><h2>Retention and your choices</h2><p>Information is kept while needed to operate your account and community features, meet operational and safety needs, or comply with applicable obligations. You can update profile information in account settings. To ask a question or request access, correction or deletion, contact <a className="link" href="mailto:thecortex.aiml26@gmail.com">the CORTEX team</a>. Some records may need to be retained where necessary for security, moderation or legal reasons.</p></section>
      <section><h2>Security and external links</h2><p>The site uses HTTPS and access controls, and stores password hashes rather than plain-text passwords. No online service can guarantee absolute security. Links to external websites are governed by those websites’ own privacy practices.</p></section>
      <section><h2>Changes and contact</h2><p>We may update this policy when the service changes. The current version and its update date will appear on this page. For questions, email <a className="link" href="mailto:thecortex.aiml26@gmail.com">thecortex.aiml26@gmail.com</a>.</p><p><Link className="link" href="/terms">Read the Terms &amp; conditions</Link>.</p></section>
    </article>
    <SiteFooter />
  </>;
}
