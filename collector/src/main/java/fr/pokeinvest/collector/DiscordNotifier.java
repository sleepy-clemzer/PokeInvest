package fr.pokeinvest.collector;

import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Publie sur un salon Discord via un webhook (gratuit). */
public final class DiscordNotifier {

    /** Limite Discord : 2000 caractères par message. */
    static final int MAX_LENGTH = 1900;

    private final String webhookUrl;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final ObjectMapper mapper = new ObjectMapper();

    public DiscordNotifier(String webhookUrl) {
        this.webhookUrl = webhookUrl;
    }

    /** Publie un message (découpé si besoin), sans jamais notifier personne (@mentions désactivées). */
    public void send(String message) throws IOException, InterruptedException {
        List<String> lines = List.of(message.split("\n", -1));
        for (String chunk : chunks(lines.get(0), lines.subList(1, lines.size()))) {
            String body = mapper.writeValueAsString(Map.of("content", chunk, "allowed_mentions", Map.of("parse", List.of())));
            HttpRequest req = HttpRequest.newBuilder(URI.create(webhookUrl))
                    .timeout(Duration.ofSeconds(15))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() / 100 != 2) {
                throw new IOException("Discord a répondu HTTP " + res.statusCode());
            }
            Thread.sleep(500);
        }
    }

    static List<String> chunks(String title, List<String> lines) {
        List<String> out = new ArrayList<>();
        StringBuilder sb = new StringBuilder(title);
        for (String line : lines) {
            if (sb.length() + line.length() + 1 > MAX_LENGTH) {
                out.add(sb.toString());
                sb = new StringBuilder();
            }
            if (!sb.isEmpty()) {
                sb.append('\n');
            }
            sb.append(line);
        }
        if (!sb.isEmpty()) {
            out.add(sb.toString());
        }
        return out;
    }
}
