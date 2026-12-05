package fr.pokeinvest.collector;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ReleasesTest {

    @TempDir
    Path dir;

    private Path file() throws Exception {
        Path f = dir.resolve("releases.json");
        Files.writeString(f, "{\"releases\":[{\"id\":\"me07\",\"names\":{\"fr\":\"Poings Fluides\",\"en\":\"Flowing Fists\"},\"date\":\"2027-02-06\"}]}");
        return f;
    }

    @Test
    void veilleEtProchaineSortie() throws Exception {
        Path f = file();
        assertEquals("📅 Demain : sortie de **Poings Fluides** en boutique !", Releases.line(f, LocalDate.parse("2027-02-05")).orElseThrow());
        assertEquals("📅 Prochaine sortie : **Poings Fluides** le 06/02 (dans 10 jours)", Releases.line(f, LocalDate.parse("2027-01-27")).orElseThrow());
        assertTrue(Releases.line(f, LocalDate.parse("2026-12-05")).isEmpty(), "trop loin");
        assertTrue(Releases.line(f, LocalDate.parse("2027-02-07")).isEmpty(), "déjà sortie");
        assertTrue(Releases.line(dir.resolve("absent.json"), LocalDate.parse("2027-02-05")).isEmpty());
    }
}
