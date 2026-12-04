package fr.pokeinvest.collector;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class PriceCsvTest {

    private static final LocalDate DAY = LocalDate.of(2026, 12, 4);

    @Test
    void writesHeaderOnceAndIsIdempotent(@TempDir Path dir) throws Exception {
        Path file = dir.resolve("data/prices.csv");
        PriceCsv csv = new PriceCsv(file);
        List<PriceRow> rows = List.of(
                new PriceRow(DAY, "sv03.5-199", "cardmarket", "trend", new BigDecimal("52.30"), "EUR"),
                new PriceRow(DAY, "sv03.5-199", "tcgplayer", "market-holofoil", new BigDecimal("61.20"), "USD"));

        assertEquals(2, csv.append(rows));
        assertEquals(0, csv.append(rows)); // relance le même jour : pas de doublon

        List<String> lines = Files.readAllLines(file);
        assertEquals(3, lines.size());
        assertEquals(PriceCsv.HEADER, lines.get(0));
        assertEquals("2026-12-04,sv03.5-199,cardmarket,trend,52.30,EUR", lines.get(1));

        // le lendemain, les mêmes métriques sont ajoutées
        List<PriceRow> tomorrow = rows.stream()
                .map(r -> new PriceRow(DAY.plusDays(1), r.cardId(), r.source(), r.metric(), r.price(), r.currency()))
                .toList();
        assertEquals(2, csv.append(tomorrow));
        assertEquals(5, Files.readAllLines(file).size());
    }

    @Test
    void repairsMissingTrailingNewline(@TempDir Path dir) throws Exception {
        Path file = dir.resolve("prices.csv");
        Files.writeString(file, PriceCsv.HEADER + "\n2026-12-03,a-1,cardmarket,trend,1.00,EUR");
        new PriceCsv(file).append(List.of(new PriceRow(DAY, "a-1", "cardmarket", "trend", BigDecimal.ONE, "EUR")));
        assertEquals(3, Files.readAllLines(file).size());
    }
}
