export type PackageCategoryKey =
  | 'ANNUAL_MEMBERSHIP'
  | 'SEMI_PRIVATE'
  | 'PREMIUM'
  | 'SENIOR_CITIZENS'
  | 'WOMENS_GROUP';

export interface MasterPackageSpec {
  key: string;
  name: string;
  serviceType: PackageCategoryKey;
  sessionCount: number;
  price: number; // GST-inclusive INR
  validityDays: number;
  validityLabel: string;
  sessionLabel: string;
  gstInclusive: boolean;
}

export interface CategoryMeta {
  key: PackageCategoryKey;
  label: string;
  shortLabel: string;
  priceDisplay: string;
  subLabel: string;
  defaultPrice: number;
  defaultSessions: number;
  defaultValidityDays: number;
  maxCapacity: number;
  color: 'emerald' | 'purple' | 'amber' | 'blue' | 'pink';
}

export const PACKAGE_CATEGORIES: Record<PackageCategoryKey, CategoryMeta> = {
  ANNUAL_MEMBERSHIP: {
    key: 'ANNUAL_MEMBERSHIP',
    label: 'Annual Membership',
    shortLabel: 'Annual',
    priceDisplay: '₹17,500',
    subLabel: 'Validity: 12 Months • GST Incl.',
    defaultPrice: 17500,
    defaultSessions: 0,
    defaultValidityDays: 365,
    maxCapacity: 4,
    color: 'emerald',
  },
  SEMI_PRIVATE: {
    key: 'SEMI_PRIVATE',
    label: 'Semi-Private Training',
    shortLabel: 'Semi-Private',
    priceDisplay: '₹8,000 – ₹12,000',
    subLabel: '12 Sessions (₹8k) • 20 Sessions (₹12k)',
    defaultPrice: 8000,
    defaultSessions: 12,
    defaultValidityDays: 60,
    maxCapacity: 6,
    color: 'purple',
  },
  PREMIUM: {
    key: 'PREMIUM',
    label: 'One-on-One Personal Training',
    shortLabel: '1:1 Personal',
    priceDisplay: '₹12,000 – ₹18,000',
    subLabel: '12 Sessions (₹12k) • 20 Sessions (₹18k)',
    defaultPrice: 12000,
    defaultSessions: 12,
    defaultValidityDays: 60,
    maxCapacity: 1,
    color: 'amber',
  },
  SENIOR_CITIZENS: {
    key: 'SENIOR_CITIZENS',
    label: 'Senior Citizens Group Program',
    shortLabel: 'Senior Citizens',
    priceDisplay: '₹6,000',
    subLabel: '2 Sessions/Week • GST Incl.',
    defaultPrice: 6000,
    defaultSessions: 8,
    defaultValidityDays: 30,
    maxCapacity: 8,
    color: 'blue',
  },
  WOMENS_GROUP: {
    key: 'WOMENS_GROUP',
    label: "Women's Group Program",
    shortLabel: "Women's Group",
    priceDisplay: '₹7,500',
    subLabel: '3 Sessions/Week • GST Incl.',
    defaultPrice: 7500,
    defaultSessions: 12,
    defaultValidityDays: 30,
    maxCapacity: 8,
    color: 'pink',
  },
};

export const MASTER_PACKAGE_CATALOG: MasterPackageSpec[] = [
  {
    key: 'annual-membership-12m',
    name: 'Annual Membership (12 Months)',
    serviceType: 'ANNUAL_MEMBERSHIP',
    sessionCount: 0,
    price: 17500,
    validityDays: 365,
    validityLabel: '12 Months (365 Days)',
    sessionLabel: 'Unlimited / Annual Access',
    gstInclusive: true,
  },
  {
    key: 'semi-private-12',
    name: 'Semi-Private Training (12 Sessions)',
    serviceType: 'SEMI_PRIVATE',
    sessionCount: 12,
    price: 8000,
    validityDays: 60,
    validityLabel: '60 Days',
    sessionLabel: '12 Sessions',
    gstInclusive: true,
  },
  {
    key: 'semi-private-20',
    name: 'Semi-Private Training (20 Sessions)',
    serviceType: 'SEMI_PRIVATE',
    sessionCount: 20,
    price: 12000,
    validityDays: 90,
    validityLabel: '90 Days',
    sessionLabel: '20 Sessions',
    gstInclusive: true,
  },
  {
    key: 'one-on-one-12',
    name: 'One-on-One Personal Training (12 Sessions)',
    serviceType: 'PREMIUM',
    sessionCount: 12,
    price: 12000,
    validityDays: 60,
    validityLabel: '60 Days',
    sessionLabel: '12 Sessions',
    gstInclusive: true,
  },
  {
    key: 'one-on-one-20',
    name: 'One-on-One Personal Training (20 Sessions)',
    serviceType: 'PREMIUM',
    sessionCount: 20,
    price: 18000,
    validityDays: 90,
    validityLabel: '90 Days',
    sessionLabel: '20 Sessions',
    gstInclusive: true,
  },
  {
    key: 'senior-citizens-group',
    name: 'Senior Citizens Group Program (2 Sessions/Week)',
    serviceType: 'SENIOR_CITIZENS',
    sessionCount: 8,
    price: 6000,
    validityDays: 30,
    validityLabel: '30 Days (2 Sessions/Week)',
    sessionLabel: '2 Sessions/Week (8/mo)',
    gstInclusive: true,
  },
  {
    key: 'womens-group',
    name: "Women's Group Program (3 Sessions/Week)",
    serviceType: 'WOMENS_GROUP',
    sessionCount: 12,
    price: 7500,
    validityDays: 30,
    validityLabel: '30 Days (3 Sessions/Week)',
    sessionLabel: '3 Sessions/Week (12/mo)',
    gstInclusive: true,
  },
];

export function getCategoryMeta(serviceType?: string | null): CategoryMeta {
  if (serviceType && serviceType in PACKAGE_CATEGORIES) {
    return PACKAGE_CATEGORIES[serviceType as PackageCategoryKey];
  }
  return PACKAGE_CATEGORIES.SEMI_PRIVATE;
}

export function getServiceDisplayName(serviceType?: string | null): string {
  switch (serviceType) {
    case 'ANNUAL_MEMBERSHIP':
      return 'Annual Membership';
    case 'SEMI_PRIVATE':
      return 'Semi-Private Training';
    case 'PREMIUM':
      return 'One-on-One Personal Training';
    case 'SENIOR_CITIZENS':
      return 'Senior Citizens Group';
    case 'WOMENS_GROUP':
      return "Women's Group";
    case 'ASSESSMENT':
      return 'Clinical Assessment';
    case 'CONSULTATION':
      return 'Consultation';
    default:
      return (serviceType || 'SEMI_PRIVATE').replace(/_/g, ' ');
  }
}

export function getPackageValidityLabel(serviceType?: string | null, validityDays?: number): string {
  if (serviceType === 'ANNUAL_MEMBERSHIP' || validityDays === 365) {
    return '12 Months (365 Days)';
  }
  if (serviceType === 'SENIOR_CITIZENS') {
    return `${validityDays || 30} Days • 2 Sessions/Week`;
  }
  if (serviceType === 'WOMENS_GROUP') {
    return `${validityDays || 30} Days • 3 Sessions/Week`;
  }
  return `${validityDays || 60} Days`;
}

export function getPackageSessionLabel(serviceType?: string | null, sessionCount?: number): string {
  if (serviceType === 'ANNUAL_MEMBERSHIP' || sessionCount === 0) {
    return 'Unlimited (12 Months)';
  }
  if (serviceType === 'SENIOR_CITIZENS') {
    return `2 Sessions/Week (${sessionCount || 8})`;
  }
  if (serviceType === 'WOMENS_GROUP') {
    return `3 Sessions/Week (${sessionCount || 12})`;
  }
  return `${sessionCount ?? 12} Sessions`;
}

export function getDefaultPackagePrice(serviceType?: string | null): number {
  return getCategoryMeta(serviceType).defaultPrice;
}
