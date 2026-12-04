package fr.pokeinvest.collector;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Une ligne de prices.csv : un prix, pour une carte, une source et une métrique, à une date.
 *
 * @param date     jour de collecte (fuseau Europe/Paris)
 * @param cardId   identifiant TCGdex, ex. sv03.5-199
 * @param source   cardmarket | tcgplayer
 * @param metric   ex. trend, avg30, trend-holo, market-holofoil
 * @param price    prix dans la devise de la source
 * @param currency EUR | USD
 */
public record PriceRow(LocalDate date, String cardId, String source, String metric,
                       BigDecimal price, String currency) {

    /** Clé d'unicité : une seule valeur par jour, carte, source et métrique. */
    public String key() {
        return date + "|" + cardId + "|" + source + "|" + metric;
    }
}
