import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/ui/page-head";
import { SiteFooter } from "@/components/site/footer";

export const metadata: Metadata = {
  title: "Terms & conditions",
  description: "Terms for using the CORTEX AI-focused student society website and community features.",
};

const updated = "3 November 2026";

export default function TermsPage() {
  return <>
    <PageHead eyebrow="Using CORTEX" title="Terms & conditions">Last updated {updated}. By using the CORTEX website, you agree to follow these terms and the community rules described here.</PageHead>
    <article className="container legal-page">
      <section><h2>The service</h2><p>CORTEX is a college-wide student community at Dronacharya College of Engineering, Gurugram University. It welcomes students interested in artificial intelligence, software, data and technology from every branch. The website provides public information and online tools for accounts, learning, events, articles, discussions, teams and membership applications.</p></section>
      <section><h2>Your account</h2><p>Give accurate account information, keep your sign-in details secure and tell the CORTEX team if you believe someone has accessed your account without permission. You are responsible for activity carried out through your account. CORTEX may restrict accounts that violate these terms or put the community at risk.</p></section>
      <section><h2>Community conduct</h2><p>Do not use the site to harass people, impersonate others, post unlawful or harmful material, distribute spam or malware, interfere with the service, or attempt to access accounts or data without authorization. Follow event instructions and respect the privacy of other participants.</p></section>
      <section><h2>Your content</h2><p>You retain ownership of content you submit. You give CORTEX permission to store, display and distribute that content as needed to operate the features you use, including showing articles, comments and team information to their intended audiences. You confirm that you have the rights needed to submit the content. You can ask the team to remove content or an account, subject to moderation, safety and record-keeping needs.</p></section>
      <section><h2>Membership and events</h2><p>Creating an account or submitting an application does not make you a CORTEX Community member. Membership applications open after a session ends, when current third-year members move into fourth year, or when a Community position becomes vacant. Selection includes auditions; administrators communicate the audition arrangements and outcome. Event registration is subject to the event’s availability, capacity and any event-specific instructions.</p></section>
      <section><h2>Content and availability</h2><p>Learning materials and community posts are provided for general educational and informational use; they are not professional advice. CORTEX may change, suspend or remove site features or content to maintain the service, comply with obligations or protect the community. External sites are operated independently and are not controlled by CORTEX.</p></section>
      <section><h2>Questions</h2><p>For questions about these terms or a request concerning your account or content, contact <a className="link" href="mailto:thecortex.aiml26@gmail.com">the CORTEX team</a>.</p><p><Link className="link" href="/privacy">Read the Privacy policy</Link>.</p></section>
    </article>
    <SiteFooter />
  </>;
}
