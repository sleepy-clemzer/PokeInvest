package fr.pokeinvest.collector;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Bilan quotidien publié sur le salon Discord : humeur du marché, puis les alertes de chaque dresseur. */
public final class DailyDigest {

    private static final DateTimeFormatter FR = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private DailyDigest() {
    }

    /**
     * @param byTrainer nom du dresseur → ses alertes du jour (clé vide : alertes communes, sans nom)
     */
    public static String message(LocalDate day, Map<String, List<AlertEngine.Alert>> byTrainer, Optional<MarketMood> mood) {
        StringBuilder sb = new StringBuilder("**📟 Dresseur Capital — bilan du ").append(day.format(FR)).append("**");
        mood.ifPresent(m -> sb.append("\nMarché ").append(m.label()).append(" : ▲ ").append(m.up())
                .append(" en hausse · ● ").append(m.flat()).append(" stables · ▼ ").append(m.down()).append(" en baisse"));

        boolean any = false;
        for (Map.Entry<String, List<AlertEngine.Alert>> e : byTrainer.entrySet()) {
            if (e.getValue().isEmpty()) {
                continue;
            }
            any = true;
            sb.append("\n");
            if (!e.getKey().isBlank()) {
                sb.append("\n**").append(e.getKey().replace("*", "").replace("@", "")).append("**");
            }
            e.getValue().forEach(a -> sb.append("\n• ").append(a.message()));
        }
        if (!any) {
            sb.append("\n\nAucune alerte aujourd'hui : toutes les cartes suivies restent dans vos seuils.");
        }
        return sb.toString();
    }
}
