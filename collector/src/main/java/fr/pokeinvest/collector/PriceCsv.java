package fr.pokeinvest.collector;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Stockage append-only de l'historique dans un CSV :
 * {@code date,card_id,source,metric,price,currency}.
 *
 * <p>Idempotent : relancer la collecte le même jour n'ajoute pas de doublons.
 */
public final class PriceCsv {

    public static final String HEADER = "date,card_id,source,metric,price,currency";

    private final Path file;

    public PriceCsv(Path file) {
        this.file = file;
    }

    /** Clés (date|carte|source|métrique) déjà présentes pour la date donnée. */
    Set<String> existingKeys(String datePrefix) throws IOException {
        Set<String> keys = new HashSet<>();
        if (!Files.exists(file)) {
            return keys;
        }
        try (var lines = Files.lines(file, StandardCharsets.UTF_8)) {
            lines.filter(l -> l.startsWith(datePrefix + ","))
                    .forEach(l -> {
                        String[] c = l.split(",", -1);
                        if (c.length >= 4) {
                            keys.add(c[0] + "|" + c[1] + "|" + c[2] + "|" + c[3]);
                        }
                    });
        } catch (UncheckedIOException e) {
            throw e.getCause();
        }
        return keys;
    }

    /**
     * Ajoute les lignes absentes du fichier.
     *
     * @return nombre de lignes réellement écrites
     */
    public int append(List<PriceRow> rows) throws IOException {
        if (rows.isEmpty()) {
            return 0;
        }
        if (file.getParent() != null) {
            Files.createDirectories(file.getParent());
        }
        boolean needsHeader = !Files.exists(file) || Files.size(file) == 0;
        boolean needsNewline = !needsHeader && !endsWithNewline();

        Set<String> known = new HashSet<>();
        for (String date : rows.stream().map(r -> r.date().toString()).distinct().toList()) {
            known.addAll(existingKeys(date));
        }

        StringBuilder sb = new StringBuilder();
        if (needsHeader) {
            sb.append(HEADER).append('\n');
        } else if (needsNewline) {
            sb.append('\n');
        }
        int written = 0;
        for (PriceRow r : rows) {
            if (known.add(r.key())) {
                sb.append(r.date()).append(',')
                        .append(r.cardId()).append(',')
                        .append(r.source()).append(',')
                        .append(r.metric()).append(',')
                        .append(r.price().toPlainString()).append(',')
                        .append(r.currency()).append('\n');
                written++;
            }
        }
        if (written > 0 || needsHeader) {
            Files.writeString(file, sb.toString(), StandardCharsets.UTF_8,
                    StandardOpenOption.CREATE, StandardOpenOption.APPEND);
        }
        return written;
    }

    private boolean endsWithNewline() throws IOException {
        byte[] bytes = Files.readAllBytes(file);
        return bytes.length == 0 || bytes[bytes.length - 1] == '\n';
    }
}
