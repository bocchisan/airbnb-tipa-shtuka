import "server-only";
import { PaymentsNotConfigured, type PaymentProvider } from "./types";
import { testProvider } from "./test-provider";

/**
 * Какая платёжка включена: PAYMENTS_PROVIDER.
 * test — встроенная тестовая (форма карты на самом сайте, ничего не списывает).
 * По умолчанию test при разработке и ничего в бою, чтобы тестовая не включилась случайно.
 */
export function providerName(): string {
  return process.env.PAYMENTS_PROVIDER ?? (process.env.NODE_ENV === "production" ? "none" : "test");
}

export function isTestPayments(): boolean {
  return providerName() === "test";
}

export function getProvider(): PaymentProvider {
  switch (providerName()) {
    case "test":
      return testProvider;
    default:
      throw new PaymentsNotConfigured();
  }
}

/** Комиссия площадки в процентах (в макетах 5%). */
export function platformFee(amount: number): number {
  const pct = Number(process.env.PLATFORM_FEE_PERCENT ?? 5);
  return Math.round((amount * pct) / 100);
}
