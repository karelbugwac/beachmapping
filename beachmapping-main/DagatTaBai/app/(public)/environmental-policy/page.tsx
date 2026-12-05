import React from 'react';

export const metadata = {
  title: 'Environmental Policy | Dagat Ta Bai',
  description:
    'Our commitment to coastal conservation, marine ecosystem protection, and visitor privacy in Barangay Binongkalan, Catmon, Cebu.',
};

export default function EnvironmentalPolicyPage() {
  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] transition-colors duration-200">
      
      <div className="max-w-4xl mx-auto px-7 sm:px-8 lg:px-8 pt-8 sm:pt-12 pb-6 text-center space-y-2">
        <h1 className="ui-section-title">
          Environmental Policy
        </h1>
        <p className="ui-card-body text-[var(--color-text-secondary)]">
          Updated on November 22, 2026
        </p>
      </div>

      <div className="max-w-3xl mx-auto px-7 sm:px-8 lg:px-8 pb-24 space-y-8 ui-body text-[var(--color-text-secondary)]">
        
        <section className="space-y-3">
          <h2 className="ui-card-title">
            1. Ecological Solid Waste Management (RA 9003)
          </h2>

          <p className="text-justify">
            In strict compliance with Philippine Republic Act No. 9003 (Ecological Solid Waste Management Act of 2000) and Municipal Ordinances of Catmon, Cebu:
          </p>

          <ul className="space-y-2 list-disc pl-5">
            <li className="text-justify">
              <strong className="text-[var(--color-title)]">Clean As You Go (CLAYGO):</strong> Every visitor and cottage renter is expected to clean up their eating and recreational areas before departure.
            </li>
            <li className="text-justify">
              <strong className="text-[var(--color-title)]">Shoreline Plastic Prevention:</strong> We actively discourage single-use plastic wrappers, straws, and disposable containers on the beach. Resort operators provide segregated receptacles for biodegradable, recyclable, and residual waste.
            </li>
            <li className="text-justify">
              <strong className="text-[var(--color-title)]">Zero Coastal Dumping:</strong> Disposal of garbage, bottles, cigarette butts, or food waste into the sea is strictly prohibited and subject to penalties.
            </li>
          </ul>
        </section>

        <section className="space-y-3 border-t border-[var(--color-border)] pt-6">
          <h2 className="ui-card-title">
            2. Marine Life &amp; Coral Sanctuary Preservation
          </h2>

          <p className="text-justify">
            Binongkalan’s coastline is home to vibrant reef habitats, marine flora, and seasonal sea creatures:
          </p>

          <ul className="space-y-2 list-disc pl-5">
            <li className="text-justify">
              <strong className="text-[var(--color-title)]">Look, Don&apos;t Touch:</strong> Swimmers and snorkelers must never stand, walk, or anchor boats on live coral colonies or seagrass beds.
            </li>
            <li className="text-justify">
              <strong className="text-[var(--color-title)]">Reef-Safe Sunscreen Recommended:</strong> We encourage sunscreen free from oxybenzone and octinoxate to prevent coral bleaching in shallow swimming coves.
            </li>
            <li className="text-justify">
              <strong className="text-[var(--color-title)]">Wildlife Protection:</strong> Harassing, capturing, or disturbing marine turtles, crabs, or coastal wildlife is forbidden under national wildlife protection laws.
            </li>
          </ul>
        </section>

        <section className="space-y-3 border-t border-[var(--color-border)] pt-6">
          <h2 className="ui-card-title">
            3. Report Inquiries
          </h2>

          <p className="text-justify">
            If you see someone violating our environmental policies, feel free to report it to our team directly at:
          </p>

          <p>
            <a
              href="mailto:contact.dagattabai@gmail.com"
              className="font-semibold text-[var(--color-title)] hover:underline break-all"
            >
              contact.dagattabai@gmail.com
            </a>
          </p>
        </section>

      </div>
    </div>
  );
}
