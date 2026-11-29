/** The link to the purchase-request dialog on the Đặt hàng screen, opened on one request when a reference names it. A request is named by its code, else its id. */
export const requestsHref = (reference?: string) => reference ? `/sales/orders?requests=open&request=${encodeURIComponent(reference)}` : "/sales/orders?requests=open";
