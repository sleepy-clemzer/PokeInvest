package fr.pokeinvest.collector;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class AlertEngineTest {

    private static final LocalDate D = LocalDate.of(2026, 12, 20);
    private static final Watchlist.Entry CARD = new Watchlist.Entry("a-1", "Carte A", null, new BigDecimal("15"), null);

    /** Remplit 20 jours de prix : 100 € jusqu'à D-3, puis {@code tail} pour D-2, D-1, D. */
    private static PriceHistory history(String... tail) {
        PriceHistory h = new PriceHistory();
        for (int i = 20; i >= 3; i--) {
            h.put("a-1", D.minusDays(i), new BigDecimal("100"));
        }
        for (int i = 0; i < tail.length; i++) {
            h.put("a-1", D.minusDays(tail.length - 1 - i), new BigDecimal(tail[i]));
        }
        return h;
    }

    @Test
    void riseConfirmedThreeDaysFiresOnce() {
        PriceHistory h = history("120", "121", "122");
        List<AlertEngine.Alert> alerts = new AlertEngine(h).evaluate(List.of(CARD), D);
        assertEquals(1, alerts.size());
        assertEquals(AlertEngine.Type.HAUSSE, alerts.get(0).type());
        assertEquals(new BigDecimal("22.00"), alerts.get(0).variationPct());

        // le lendemain, la hausse tient toujours : pas de nouvelle alerte
        h.put("a-1", D.plusDays(1), new BigDecimal("125"));
        assertTrue(new AlertEngine(h).evaluate(List.of(CARD), D.plusDays(1)).isEmpty());
    }

    @Test
    void riseNotYetConfirmedIsIgnored() {
        assertTrue(new AlertEngine(history("100", "120", "125")).evaluate(List.of(CARD), D).isEmpty());
    }

    @Test
    void fallFiresOnFirstDay() {
        List<AlertEngine.Alert> alerts = new AlertEngine(history("100", "100", "80")).evaluate(List.of(CARD), D);
        assertEquals(1, alerts.size());
        assertEquals(AlertEngine.Type.BAISSE, alerts.get(0).type());
        assertEquals(new BigDecimal("-20.00"), alerts.get(0).variationPct());
    }

    @Test
    void cheapCardsAreIgnored() {
        PriceHistory h = new PriceHistory();
        for (int i = 10; i >= 0; i--) {
            h.put("a-1", D.minusDays(i), i > 3 ? new BigDecimal("2") : new BigDecimal("4"));
        }
        assertTrue(new AlertEngine(h).evaluate(List.of(CARD), D).isEmpty());
    }

    @Test
    void priceUnderTargetFiresWhenCrossing() {
        Watchlist.Entry target = new Watchlist.Entry("a-1", "Carte A", null, null, new BigDecimal("95"));
        List<AlertEngine.Alert> alerts = new AlertEngine(history("100", "100", "94")).evaluate(List.of(target), D);
        assertTrue(alerts.stream().anyMatch(a -> a.type() == AlertEngine.Type.SEUIL));

        // déjà sous le seuil la veille : pas de nouvelle alerte
        List<AlertEngine.Alert> again = new AlertEngine(history("100", "94", "93")).evaluate(List.of(target), D);
        assertTrue(again.stream().noneMatch(a -> a.type() == AlertEngine.Type.SEUIL));
    }

    @Test
    void discordChunksStayUnderLimit() {
        List<String> lines = java.util.Collections.nCopies(100, "x".repeat(80));
        List<String> chunks = DiscordNotifier.chunks("Titre", lines);
        assertTrue(chunks.size() > 1);
        chunks.forEach(c -> assertTrue(c.length() <= DiscordNotifier.MAX_LENGTH));
    }
}
