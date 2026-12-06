package fr.pokeinvest.collector.market;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/** Client HTTP poli : pause entre deux appels, 3 tentatives avec backoff sur erreurs réseau / 429 / 5xx. */
public final class HttpJsonFetcher implements JsonFetcher {

    private static final int MAX_ATTEMPTS = 3;

    private final String baseUrl;
    private final long delayMs;
    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();
    private final ObjectMapper mapper = new ObjectMapper();
    private long lastCall;

    public HttpJsonFetcher(String baseUrl, long delayMs) {
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        this.delayMs = delayMs;
    }

    @Override
    public JsonNode get(String path) throws IOException, InterruptedException {
        IOException last = null;
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            long wait = lastCall + delayMs - System.currentTimeMillis();
            if (wait > 0) {
                Thread.sleep(wait);
            }
            lastCall = System.currentTimeMillis();
            try {
                HttpResponse<String> res = http.send(HttpRequest.newBuilder(URI.create(baseUrl + path))
                        .timeout(Duration.ofSeconds(20))
                        .header("Accept", "application/json")
                        .header("User-Agent", "DresseurCapital-market-scan (+https://github.com/sleepy-clemzer/PokeInvest)")
                        .GET().build(), HttpResponse.BodyHandlers.ofString());
                int s = res.statusCode();
                if (s == 404) {
                    return null;
                }
                if (s == 200) {
                    return mapper.readTree(res.body());
                }
                last = new IOException("HTTP " + s + " sur " + path);
                if (s < 500 && s != 429) {
                    throw last;
                }
            } catch (IOException e) {
                last = e;
            }
            Thread.sleep(1500L * attempt * attempt);
        }
        throw last;
    }
}
