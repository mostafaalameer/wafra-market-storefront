export const ONLINE_ORDER_STATUS_LABELS_AR: Record<string, string> = {
  PENDING: 'تم استلام الطلب',
  CONFIRMED: 'تم تأكيد الطلب',
  PREPARING: 'جاري تجهيز الطلب',
  OUT_FOR_DELIVERY: 'في الطريق للتوصيل',
  DELIVERED: 'تم التسليم بنجاح',
  CANCELLED: 'تم إلغاء الطلب',
};

export function getCustomerDisplayName(customer: {
  name?: string | null;
  customerCode?: number | null;
}): string {
  if (customer.name && customer.name.trim().length > 0) {
    return customer.name.trim();
  }
  if (customer.customerCode !== null && customer.customerCode !== undefined) {
    return `عميل #${customer.customerCode}`;
  }
  return 'عميل وفرة ماركت';
}
