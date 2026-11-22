import type { ReactNode } from 'react';

/** What MaterialsPage gives each section to draw where its own header used to be: the shared header and the switch, with the section's buttons. */
export type SectionHead = (actions: ReactNode) => ReactNode;
