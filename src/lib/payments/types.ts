/**
 * Сменный модуль оплаты. Сайт работает с платёжкой только через этот интерфейс,
 * поэтому тестовую платёжку потом можно заменить на PayMe, Rapyd или другую, не трогая экраны.
 */

/** Что платёжка знает о платеже. Сайт верит только этому, а не браузеру. */
export type ProviderSale = {
  ref: string;
  invoiceId: string;
  clientId: string;
  amount: number; // агороты
  fee: number; // комиссия площадки, агороты
  status: "initial" | "completed" | "failed" | "refunded" | "chargeback";
};

/** Сигнал от платёжки после разбора и проверки подписи. */
export type ProviderEvent = {
  eventId: string;
  type: "sale-complete" | "sale-failure" | "refund" | "chargeback";
  ref: string;
  raw: unknown;
};

export interface PaymentProvider {
  readonly name: string;
  /** Ссылка, где помощник подключает выплаты (банковский счёт, документы). */
  connectPayouts(input: { personId: string; phone: string | null; name: string | null; returnUrl: string }): Promise<{ url: string }>;
  /** Создаёт платёж и возвращает страницу с формой карты. */
  createCheckout(input: {
    invoiceId: string; helperAccountId: string | null; clientId: string; amount: number; fee: number;
    title: string; returnUrl: string; callbackUrl: string;
  }): Promise<{ url: string; ref: string }>;
  /** Разбирает входящий сигнал. null — подпись не сошлась. */
  parseWebhook(req: Request): Promise<ProviderEvent | null>;
  /** Перепроверка платежа запросом к платёжке. */
  getSale(ref: string): Promise<ProviderSale | null>;
}

export class PaymentsNotConfigured extends Error {
  constructor() {
    super("payments_not_configured");
  }
}
