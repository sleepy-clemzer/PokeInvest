package fr.pokeinvest.collector;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class AppTest {

    private static final LocalDate DAY = LocalDate.of(2026, 12, 4);

    private static PriceSource fake(String failingId) {
        return new PriceSource() {
            public String name() {
                return "fake";
            }

            public List<PriceRow> fetch(String cardId, LocalDate date) throws IOException {
                if (cardId.equals(failingId)) {
                    throw new IOException("boom");
                }
                return List.of(new PriceRow(date, cardId, "cardmarket", "trend", BigDecimal.TEN, "EUR"));
            }
        };
    }

    @Test
    void partialFailureStillWritesAndSucceeds(@TempDir Path dir) throws Exception {
        Path wl = dir.resolve("watchlist.json");
        Files.writeString(wl, "[{\"id\":\"a-1\"},{\"id\":\"b-2\",\"achat\":12.5,\"alerte\":15}]");
        Path csv = dir.resolve("prices.csv");

        assertEquals(0, App.run(wl, csv, fake("b-2"), DAY));
        assertEquals(2, Files.readAllLines(csv).size());
    }

    @Test
    void allFailingReturnsError(@TempDir Path dir) throws Exception {
        Path wl = dir.resolve("watchlist.json");
        Files.writeString(wl, "[{\"id\":\"a-1\"}]");
        assertEquals(1, App.run(wl, dir.resolve("prices.csv"), fake("a-1"), DAY));
    }

    @Test
    void invalidWatchlistReturnsConfigError(@TempDir Path dir) throws Exception {
        Path wl = dir.resolve("watchlist.json");
        Files.writeString(wl, "[{\"id\":\"a-1\"},{\"id\":\"a-1\"}]");
        assertEquals(2, App.run(wl, dir.resolve("prices.csv"), fake(null), DAY));
    }
}
