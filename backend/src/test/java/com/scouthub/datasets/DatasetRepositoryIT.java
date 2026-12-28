package com.scouthub.datasets;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.scouthub.datasets.dto.DatasetDetail;
import com.scouthub.datasets.dto.RowsPage;
import com.scouthub.support.PostgresRepositoryTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** DatasetRepository against the real schema: JSONB rows, search, filter, numeric sort, cascade delete. */
@PostgresRepositoryTest
class DatasetRepositoryIT {

    @Autowired
    private JdbcTemplate jdbc;

    private DatasetRepository repository;
    private long id;

    @BeforeEach
    void insertDataset() {
        repository = new DatasetRepository(jdbc, new ObjectMapper());
        id = repository.insertDataset(new DatasetRepository.NewDataset(
                "Joueurs Botola", "Saison 2024", "Football", "Fichier test", "botola.csv",
                null, "analyst@esi.ac.ma", 4, 3, 0, ",", 91.5, "A",
                "{\"score\":91.5,\"grade\":\"A\",\"issues\":[]}", "[]", "[]"));
        repository.insertColumns(id, List.of(
                new DatasetRepository.NewColumn(0, "name", "TEXT", "{}"),
                new DatasetRepository.NewColumn(1, "age", "INTEGER", "{}"),
                new DatasetRepository.NewColumn(2, "value", "DECIMAL", "{}")));
        repository.insertRows(id, List.of(
                "{\"name\":\"Ayoub\",\"age\":22,\"value\":12.5}",
                "{\"name\":\"Bilal\",\"age\":\"n/a\",\"value\":3}",
                "{\"name\":\"Chakib\",\"age\":30,\"value\":40}",
                "{\"name\":\"50% sur\",\"age\":19,\"value\":null}"));
    }

    private static List<String> names(RowsPage page) {
        return page.content().stream().map(r -> r.get("name").asText()).toList();
    }

    @Test
    void listsAndFindsBySearchAndCategory() {
        assertEquals(1, repository.findAll("botola", null).size());
        assertEquals(1, repository.findAll(null, "Football").size());
        assertEquals(0, repository.findAll(null, "Basket").size());
        assertEquals(0, repository.findAll("100%", null).size());      // % is searched literally, not as a wildcard
        assertEquals("A", repository.findSummary(id).orElseThrow().qualityGrade());
    }

    @Test
    void detailKeepsColumnOrderAndStoredJson() {
        DatasetDetail detail = repository.findDetail(id).orElseThrow();
        assertEquals(List.of("name", "age", "value"), detail.columns().stream().map(c -> c.name()).toList());
        assertEquals(91.5, detail.quality().get("score").asDouble());
    }

    @Test
    void searchesValuesOnlyAndFiltersAColumn() {
        assertEquals(List.of("Bilal"), names(repository.findRows(id, 0, 50, "bil", null, null, null, false, false)));
        assertEquals(0, repository.findRows(id, 0, 50, "age", null, null, null, false, false).totalItems());
        assertEquals(List.of("Chakib"), names(repository.findRows(id, 0, 50, null, "name", "ch", null, false, false)));
        assertEquals(List.of("50% sur"), names(repository.findRows(id, 0, 50, "50%", null, null, null, false, false)));
    }

    @Test
    void sortsNumbersNumericallyWithInvalidCellsLastAndPages() {
        assertEquals(List.of("Chakib", "Ayoub", "50% sur", "Bilal"),
                names(repository.findRows(id, 0, 50, null, null, null, "age", true, true)));
        assertEquals(List.of("50% sur", "Ayoub", "Bilal", "Chakib"),
                names(repository.findRows(id, 0, 50, null, null, null, "name", false, false)));

        RowsPage second = repository.findRows(id, 1, 2, null, null, null, null, false, false);
        assertEquals(4, second.totalItems());
        assertEquals(List.of("Chakib", "50% sur"), names(second));
    }

    @Test
    void deletingADatasetDeletesItsRowsAndColumns() {
        assertTrue(repository.delete(id));
        assertTrue(repository.findSummary(id).isEmpty());
        assertEquals(0, jdbc.queryForObject("select count(*) from dataset_rows where dataset_id = ?", Integer.class, id));
        assertEquals(0, jdbc.queryForObject("select count(*) from dataset_columns where dataset_id = ?", Integer.class, id));
    }
}
