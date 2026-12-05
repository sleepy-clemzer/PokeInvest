package fr.pokeinvest.collector;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class TcgdexSourceTest {

    @Test
    void japaneseCardsUseTheJapaneseCatalog() {
        TcgdexSource s = new TcgdexSource("https://api.tcgdex.net/v2/en/cards/");
        assertEquals("https://api.tcgdex.net/v2/en/cards/sv03.5-199", s.url("sv03.5-199"));
        assertEquals("https://api.tcgdex.net/v2/ja/cards/SV2a-201", s.url("ja.SV2a-201"));
    }
}
