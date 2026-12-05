package fr.pokeinvest.collector.market;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

/**
 * Prix des cartes japonaises des classeurs (catalogue TCGdex /ja, prix Cardmarket propres à la version japonaise).
 *
 * <p>Dans le site, les cartes japonaises ont le préfixe « ja. » (ja.SV2a-201) : on scanne chaque extension
 * japonaise présente dans au moins un classeur et on écrit {@code setcards-ja.json}, importé comme setcards.json.
 */
public final class JapanScanner {

    public static final String PREFIX = "ja.";

    private final JsonFetcher api; // base https://api.tcgdex.net/v2/ja
    private final ObjectMapper mapper = new ObjectMapper();

    public JapanScanner(JsonFetcher api) {
        this.api = api;
    }

    public record Result(int sets, int cards, int priced, int failures) {
    }

    /** Extensions japonaises (sans préfixe) parmi les extensions des classeurs. */
    static Set<String> japaneseSets(Set<String> binderSets) {
        Set<String> out = new TreeSet<>();
        for (String s : binderSets) {
            if (s.startsWith(PREFIX) && s.length() > PREFIX.length()) {
                out.add(s.substring(PREFIX.length()));
            }
        }
        return out;
    }

    public Result run(Path dataDir, LocalDate today, Set<String> sets) throws IOException, InterruptedException {
        List<ObjectNode> out = new ArrayList<>();
        int cards = 0;
        int priced = 0;
        int failures = 0;
        for (String setId : sets) {
            JsonNode set;
            try {
                set = api.get("/sets/" + setId);
            } catch (IOException e) {
                failures++;
                continue;
            }
            if (set == null) {
                continue;
            }
            for (JsonNode brief : set.path("cards")) {
                String id = brief.path("id").asText();
                cards++;
                try {
                    JsonNode card = api.get("/cards/" + id);
                    if (card == null) {
                        continue;
                    }
                    ObjectNode e = toSetCard(setId, brief, card, today);
                    if (e.has("trend")) {
                        priced++;
                    }
                    out.add(e);
                } catch (IOException e) {
                    failures++;
                }
            }
        }
        write(dataDir.resolve("setcards-ja.json"), out, today);
        return new Result(sets.size(), cards, priced, failures);
    }

    ObjectNode toSetCard(String setId, JsonNode brief, JsonNode card, LocalDate today) {
        ObjectNode e = mapper.createObjectNode();
        e.put("id", PREFIX + brief.path("id").asText());
        e.put("set", PREFIX + setId);
        e.put("name", card.path("name").asText(brief.path("name").asText()));
        e.put("localId", brief.path("localId").asText());
        e.put("rarity", card.path("rarity").asText("None"));
        if (brief.hasNonNull("image")) {
            e.put("image", brief.get("image").asText());
        }
        JsonNode trend = card.path("pricing").path("cardmarket").path("trend");
        if (trend.isNumber()) {
            BigDecimal v = trend.decimalValue().setScale(2, RoundingMode.HALF_UP);
            if (v.signum() > 0) {
                e.put("trend", v);
            }
        }
        e.put("updated", today.toString());
        return e;
    }

    private void write(Path file, List<ObjectNode> cards, LocalDate today) throws IOException {
        Files.createDirectories(file.getParent());
        StringBuilder sb = new StringBuilder("{\"date\":").append(mapper.writeValueAsString(today.toString())).append(",\"cards\":[\n");
        for (int i = 0; i < cards.size(); i++) {
            sb.append(mapper.writeValueAsString(cards.get(i))).append(i < cards.size() - 1 ? ",\n" : "\n");
        }
        sb.append("]}\n");
        Files.writeString(file, sb.toString(), StandardCharsets.UTF_8);
    }
}
