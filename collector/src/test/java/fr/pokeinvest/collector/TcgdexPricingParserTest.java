package fr.pokeinvest.collector;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

class TcgdexPricingParserTest {

    private static final LocalDate DAY = LocalDate.of(2026, 12, 4);

    @Test
    void parsesCardmarketAndTcgplayer() throws Exception {
        List<PriceRow> rows;
        try (InputStream in = getClass().getResourceAsStream("/card-sv03.5-199.json")) {
            rows = TcgdexPricingParser.parse("sv03.5-199", new ObjectMapper().readTree(in), DAY);
        }
        Map<String, PriceRow> bySourceMetric = rows.stream()
                .collect(Collectors.toMap(r -> r.source() + "/" + r.metric(), r -> r));

        assertEquals(new BigDecimal("52.30"), bySourceMetric.get("cardmarket/trend").price());
        assertEquals(new BigDecimal("50.12"), bySourceMetric.get("cardmarket/avg7").price());
        assertEquals("EUR", bySourceMetric.get("cardmarket/trend").currency());
        assertEquals(new BigDecimal("61.20"), bySourceMetric.get("tcgplayer/market-holofoil").price());
        assertEquals("USD", bySourceMetric.get("tcgplayer/market-holofoil").currency());

        // les zéros et les valeurs nulles sont ignorés
        assertFalse(bySourceMetric.containsKey("cardmarket/trend-holo"));
        assertEquals(6, rows.size());
    }

    @Test
    void noPricingGivesNoRows() throws Exception {
        var card = new ObjectMapper().readTree("{\"id\":\"x-1\"}");
        assertTrue(TcgdexPricingParser.parse("x-1", card, DAY).isEmpty());
    }
}
