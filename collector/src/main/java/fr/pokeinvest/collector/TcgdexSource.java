package fr.pokeinvest.collector;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;

/** Source de prix TCGdex (gratuite, sans clé) : https://tcgdex.dev */
public final class TcgdexSource implements PriceSource {

    private static final String DEFAULT_BASE_URL = "https://api.tcgdex.net/v2/en/cards/";
    private static final int MAX_ATTEMPTS = 3;

    private final HttpClient http;
    private final ObjectMapper mapper = new ObjectMapper();
    private final String baseUrl;

    public TcgdexSource() {
        this(DEFAULT_BASE_URL);
    }

    public TcgdexSource(String baseUrl) {
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl : baseUrl + "/";
        this.http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
    }

    /** Carte japonaise du site (« ja.SV2a-201 ») : même API, catalogue /ja. */
    String url(String cardId) {
        if (cardId.startsWith("ja.")) {
            return baseUrl.replace("/en/", "/ja/") + cardId.substring(3);
        }
        return baseUrl + cardId;
    }

    @Override
    public String name() {
        return "tcgdex";
    }

    @Override
    public List<PriceRow> fetch(String cardId, LocalDate date) throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(URI.create(url(cardId)))
                .timeout(Duration.ofSeconds(20))
                .header("Accept", "application/json")
                .header("User-Agent", "DresseurCapital-collector (+https://github.com/sleepy-clemzer/PokeInvest)")
                .GET()
                .build();

        IOException last = null;
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            try {
                HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
                int status = response.statusCode();
                if (status == 404) {
                    throw new CardNotFoundException(cardId);
                }
                if (status == 200) {
                    JsonNode card = mapper.readTree(response.body());
                    return TcgdexPricingParser.parse(cardId, card, date);
                }
                last = new IOException("HTTP " + status + " pour " + cardId);
                if (status < 500 && status != 429) {
                    throw last; // erreur client : inutile de réessayer
                }
            } catch (CardNotFoundException e) {
                throw e;
            } catch (IOException e) {
                last = e;
            }
            if (attempt < MAX_ATTEMPTS) {
                Thread.sleep(1000L * attempt * attempt);
            }
        }
        throw last;
    }
}
