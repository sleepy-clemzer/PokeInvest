package fr.pokeinvest.collector.market;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class MarketScanAppTest {

    @Test
    void binderSetsReadsTheExportedList(@TempDir Path dir) throws Exception {
        Path f = dir.resolve("binder-sets.json");
        Files.writeString(f, "[\"me06\",\"base1\",\"\"]\n");
        assertEquals(Set.of("me06", "base1"), MarketScanApp.binderSets(f));
    }

    @Test
    void binderSetsIsEmptyWithoutFile(@TempDir Path dir) {
        assertTrue(MarketScanApp.binderSets(dir.resolve("absent.json")).isEmpty());
    }
}
