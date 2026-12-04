package fr.pokeinvest.collector;

import java.time.LocalDate;
import java.util.List;

/**
 * Couche d'adaptation par source de prix : chaque API (TCGdex aujourd'hui, pokemontcg.io demain)
 * a sa propre implémentation, le reste du programme ne voit que des {@link PriceRow}.
 */
public interface PriceSource {

    /** Nom court de la source, pour les logs. */
    String name();

    /**
     * Récupère les prix du jour d'une carte.
     *
     * @throws CardNotFoundException si la carte n'existe pas chez la source
     * @throws java.io.IOException   en cas d'erreur réseau persistante
     */
    List<PriceRow> fetch(String cardId, LocalDate date) throws java.io.IOException, InterruptedException;

    class CardNotFoundException extends java.io.IOException {
        public CardNotFoundException(String cardId) {
            super("Carte introuvable : " + cardId);
        }
    }
}
