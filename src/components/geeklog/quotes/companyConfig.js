// Company and loan officer details for the quote printout. Change companies
// here, in one place. The values come from the site's existing compliance
// data (src/data/compliance.js) and the site's existing Rate logo file, so the
// printout never carries a second version of the licensing text or the mark.

import {
  LO_NAME, LO_TITLE, LO_PHONE, LO_EMAIL, PERSONAL_NMLS, CORPORATE_NMLS,
  TRADE_NAME, LEGAL_ENTITY, CORPORATE_DISCLOSURE,
} from "../../../data/compliance.js";

export const COMPANY = {
  tradeName: TRADE_NAME,
  legalName: LEGAL_ENTITY,
  companyNmls: CORPORATE_NMLS,
  officerName: LO_NAME,
  officerTitle: LO_TITLE,
  officerNmls: PERSONAL_NMLS,
  phone: LO_PHONE,
  email: LO_EMAIL,
  // Same file the site sidebar uses (src/components/Sidebar.jsx). The tight
  // crop's intrinsic aspect is 58 x 24.
  logo: { src: "/rate-2color-black-tight.svg", alt: "Rate", width: 87, height: 36 },
  // Verbatim corporate disclosure, which includes the Equal Housing Lender
  // statement. Shown with the site's EHL mark.
  licensingText: CORPORATE_DISCLOSURE,
};
