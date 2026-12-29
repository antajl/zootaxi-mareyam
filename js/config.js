export const CONTACTS = {
  phoneDisplay: '+7 977 729 45 20',
  phoneRaw: '+79777294520',
  telegramUsername: 'MarishkaLoveS18',
  whatsappNumber: '79777294520',
};

export function formatRub(amount) {
  return `${Math.round(amount).toLocaleString('ru-RU')} ₽`;
}

export function calcDistanceCost(km) {
  if (km <= 0) return { cost: 0, rateLabel: '0 ₽/км' };
  if (km <= 50) return { cost: km * 38, rateLabel: '38 ₽/км' };
  if (km <= 300) return { cost: km * 32, rateLabel: '32 ₽/км' };
  return { cost: km * 26, rateLabel: '26 ₽/км (межгород)' };
}

export function pluralReviews(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count}\u00A0отзыв`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count}\u00A0отзыва`;
  return `${count}\u00A0отзывов`;
}

export function syncReviewCounts(profiCount, totalCount) {
  const profiLabel = pluralReviews(profiCount);
  const totalLabel = pluralReviews(totalCount);
  document.querySelectorAll('[data-profi-reviews-label]').forEach((el) => {
    el.textContent = profiLabel;
  });
  document.querySelectorAll('[data-total-reviews-label]').forEach((el) => {
    el.textContent = totalLabel;
  });
}
