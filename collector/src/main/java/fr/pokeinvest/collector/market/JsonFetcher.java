package fr.pokeinvest.collector.market;

import com.fasterxml.jackson.databind.JsonNode;

import java.io.IOException;

/** Lecture d'un document JSON de l'API TCGdex (chemin relatif, ex. /sets/me06). Null si 404. */
@FunctionalInterface
public interface JsonFetcher {
    JsonNode get(String path) throws IOException, InterruptedException;
}
