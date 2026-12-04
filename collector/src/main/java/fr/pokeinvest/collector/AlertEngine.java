package fr.pokeinvest.collector;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Détecte les alertes du jour à partir de l'historique Cardmarket « trend » (EUR).
 *
 * <ul>
 *   <li><b>HAUSSE</b> : +X % sur 7 jours, confirmée 3 jours de suite (filtre le bruit).
 *       Déclenchée une seule fois, le jour où la confirmation est atteinte.</li>
 *   <li><b>BAISSE</b> : −X % sur 7 jours, déclenchée le premier jour où le seuil est franchi.</li>
 *   <li><b>SEUIL</b> : prix passé sous {@code prixMax} (prix d'achat visé), le jour du franchissement.</li>
 * </ul>
 * Les cartes sous {@link #MIN_PRICE} € sont ignorées pour les variations.
 */
public final class AlertEngine {

    public enum Type { HAUSSE, BAISSE, SEUIL }

    public record Alert(LocalDate date, String cardId, String nom, Type type,
                        BigDecimal price, BigDecimal pastPrice, BigDecimal variationPct) {

        public String message() {
            String label = nom == null || nom.isBlank() ? cardId : nom + " (" + cardId + ")";
            return switch (type) {
                case HAUSSE -> String.format("📈 %s : %s € (+%s %% sur 7 j, confirmé 3 jours)", label, price, variationPct);
                case BAISSE -> String.format("📉 %s : %s € (%s %% sur 7 j)", label, price, variationPct);
                case SEUIL -> String.format("🎯 %s : %s €, sous ton seuil de %s €", label, price, pastPrice);
            };
        }
    }

    static final BigDecimal MIN_PRICE = new BigDecimal("5");
    static final BigDecimal DEFAULT_THRESHOLD_PCT = new BigDecimal("15");
    static final int WINDOW_DAYS = 7;
    static final int CONFIRMATION_DAYS = 3;
    private static final int LOOKBACK_TOLERANCE_DAYS = 3;

    private final PriceHistory history;

    public AlertEngine(PriceHistory history) {
        this.history = history;
    }

    public List<Alert> evaluate(List<Watchlist.Entry> cards, LocalDate today) {
        List<Alert> alerts = new ArrayList<>();
        for (Watchlist.Entry card : cards) {
            Optional<BigDecimal> priceToday = history.at(card.id(), today);
            if (priceToday.isEmpty()) {
                continue;
            }
            BigDecimal price = priceToday.get();
            BigDecimal threshold = card.alerte() != null && card.alerte().signum() > 0
                    ? card.alerte() : DEFAULT_THRESHOLD_PCT;

            if (price.compareTo(MIN_PRICE) >= 0) {
                Optional<BigDecimal> var = variation(card.id(), today);
                if (var.isPresent()) {
                    BigDecimal v = var.get();
                    BigDecimal past = history.onOrBefore(card.id(), today.minusDays(WINDOW_DAYS), LOOKBACK_TOLERANCE_DAYS).orElse(null);
                    if (isRise(card.id(), today, threshold) && confirmedRiseStartsToday(card.id(), today, threshold)) {
                        alerts.add(new Alert(today, card.id(), card.nom(), Type.HAUSSE, price, past, v));
                    } else if (isFall(card.id(), today, threshold) && !isFall(card.id(), today.minusDays(1), threshold)) {
                        alerts.add(new Alert(today, card.id(), card.nom(), Type.BAISSE, price, past, v));
                    }
                }
            }

            if (card.prixMax() != null && price.compareTo(card.prixMax()) <= 0) {
                Optional<BigDecimal> yesterday = history.onOrBefore(card.id(), today.minusDays(1), LOOKBACK_TOLERANCE_DAYS);
                if (yesterday.isEmpty() || yesterday.get().compareTo(card.prixMax()) > 0) {
                    alerts.add(new Alert(today, card.id(), card.nom(), Type.SEUIL, price, card.prixMax(), null));
                }
            }
        }
        return alerts;
    }

    /** Variation en % (2 décimales) entre le prix du jour et celui d'il y a 7 jours. */
    Optional<BigDecimal> variation(String cardId, LocalDate day) {
        Optional<BigDecimal> now = history.at(cardId, day);
        Optional<BigDecimal> past = history.onOrBefore(cardId, day.minusDays(WINDOW_DAYS), LOOKBACK_TOLERANCE_DAYS);
        if (now.isEmpty() || past.isEmpty() || past.get().signum() == 0) {
            return Optional.empty();
        }
        return Optional.of(now.get().subtract(past.get())
                .multiply(BigDecimal.valueOf(100))
                .divide(past.get(), 2, RoundingMode.HALF_UP));
    }

    private boolean isRise(String cardId, LocalDate day, BigDecimal threshold) {
        return variation(cardId, day).map(v -> v.compareTo(threshold) >= 0).orElse(false);
    }

    private boolean isFall(String cardId, LocalDate day, BigDecimal threshold) {
        return variation(cardId, day).map(v -> v.compareTo(threshold.negate()) <= 0).orElse(false);
    }

    /** Vrai si la hausse tient sur les 3 derniers jours et ne tenait pas déjà la veille de cette fenêtre. */
    private boolean confirmedRiseStartsToday(String cardId, LocalDate today, BigDecimal threshold) {
        for (int i = 0; i < CONFIRMATION_DAYS; i++) {
            if (!isRise(cardId, today.minusDays(i), threshold)) {
                return false;
            }
        }
        return !isRise(cardId, today.minusDays(CONFIRMATION_DAYS), threshold);
    }
}
