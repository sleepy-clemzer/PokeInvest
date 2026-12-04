package fr.pokeinvest.collector;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;

/** Lecture de data/watchlist.json. */
public final class Watchlist {

    /**
     * Une carte suivie.
     *
     * @param id     identifiant TCGdex (obligatoire), ex. sv03.5-199
     * @param nom    nom lisible, pour soi
     * @param achat  prix d'achat éventuel (EUR)
     * @param alerte  seuil d'alerte en % sur 7 jours (15 par défaut)
     * @param prixMax prix d'achat visé (EUR) : alerte quand le prix Cardmarket passe dessous
     */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Entry(String id, String nom, BigDecimal achat, BigDecimal alerte, BigDecimal prixMax) {
    }

    private Watchlist() {
    }

    public static List<Entry> load(Path file) throws IOException {
        Entry[] entries = new ObjectMapper().readValue(file.toFile(), Entry[].class);
        List<Entry> list = Arrays.stream(entries).toList();
        for (Entry e : list) {
            if (e.id() == null || e.id().isBlank()) {
                throw new IOException("Entrée sans id dans " + file);
            }
        }
        long distinct = list.stream().map(Entry::id).distinct().count();
        if (distinct != list.size()) {
            throw new IOException("Identifiants en double dans " + file);
        }
        return list;
    }
}
