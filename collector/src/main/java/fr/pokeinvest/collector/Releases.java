package fr.pokeinvest.collector;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.Optional;

/** Prochaine sortie d'extension (dashboard/shared/releases.json), pour une ligne du bilan Discord. */
public final class Releases {

    private static final DateTimeFormatter FR = DateTimeFormatter.ofPattern("dd/MM");
    /** Au-delà, la sortie est trop lointaine pour figurer dans le bilan du jour. */
    static final int HORIZON_DAYS = 14;

    private Releases() {
    }

    /** « 📅 Demain : sortie de … » la veille, « 📅 Prochaine sortie : … » dans les deux semaines, sinon rien. */
    public static Optional<String> line(Path json, LocalDate today) {
        if (!Files.exists(json)) {
            return Optional.empty();
        }
        try {
            JsonNode root = new ObjectMapper().readTree(json.toFile());
            String best = null;
            long bestDays = Long.MAX_VALUE;
            for (JsonNode r : root.path("releases")) {
                LocalDate date = LocalDate.parse(r.path("date").asText());
                long days = ChronoUnit.DAYS.between(today, date);
                if (days >= 0 && days < bestDays) {
                    bestDays = days;
                    String name = r.path("names").path("fr").asText(r.path("names").path("en").asText(r.path("id").asText()));
                    best = days == 0 ? "📅 Aujourd'hui : sortie de **" + name + "** en boutique !"
                            : days == 1 ? "📅 Demain : sortie de **" + name + "** en boutique !"
                            : "📅 Prochaine sortie : **" + name + "** le " + date.format(FR) + " (dans " + days + " jours)";
                }
            }
            return bestDays <= HORIZON_DAYS ? Optional.ofNullable(best) : Optional.empty();
        } catch (IOException | RuntimeException e) {
            System.err.println("Calendrier des sorties illisible : " + e.getMessage());
            return Optional.empty();
        }
    }
}
