import { useEffect, useState } from 'react';
import { resolveConnectContact } from '@/containers/connect/connectConfig';
import { useContactDetails } from '@/lib/data';
import { ARCH_PATH } from './arch';
import { Clients } from './Clients';
import { Contact } from './Contact';
import { Dialog } from './Dialog';
import { EnquiryForm } from './EnquiryForm';
import { Hero } from './Hero';
import { Hub } from './Hub';
import { Process } from './Process';
import { Services } from './Services';
import { Rail } from './Rail';
import { SiteNav } from './SiteNav';
import { Studio } from './Studio';
import { Work } from './Work';
import './site.css';

export function Site() {
  const [enquiring, setEnquiring] = useState(false);
  const contact = resolveConnectContact(useContactDetails());
  const enquire = () => setEnquiring(true);

  // Links such as /#contact land on the right section once the page has been built
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  return (
    <div className="site">
      <svg width="0" height="0" className="site__defs" aria-hidden="true">
        <clipPath id="arch" clipPathUnits="objectBoundingBox">
          <path d={ARCH_PATH} />
        </clipPath>
      </svg>
      <SiteNav onEnquire={enquire} />
      <Rail />
      <main>
        <Hero />
        <Studio />
        <Services />
        <Work />
        <Process />
        <Clients />
        <Hub />
        <Contact onEnquire={enquire} />
      </main>
      {enquiring && (
        <Dialog label="Start a project" onClose={() => setEnquiring(false)}>
          <EnquiryForm phone={contact.phone} email={contact.email} />
        </Dialog>
      )}
    </div>
  );
}
