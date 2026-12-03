package com.paperlineage.graph;

import com.paperlineage.ingestion.CitationEntry;
import com.paperlineage.ingestion.CitationGraph;
import com.paperlineage.ingestion.PaperMetadata;
import com.paperlineage.ingestion.PwcData;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class Neo4jWriterTest {

    @Test
    void mapsReferencesAndCitingPapersToOppositeRelationshipDirections() {
        PaperRepository repository = mock(PaperRepository.class);
        when(repository.save(any(PaperNode.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Neo4jWriter writer = new Neo4jWriter(repository);
        PaperMetadata metadata = new PaperMetadata(
                "1706.03762", "Attention Is All You Need", List.of("Vaswani"), 2017,
                "abstract", "methods", "https://arxiv.org/pdf/1706.03762", List.of());
        CitationEntry citing = new CitationEntry("s2:citing", "Citing paper", List.of(), 2020, 5);
        CitationEntry reference = new CitationEntry("s2:reference", "Referenced paper", List.of(), 2016, 50);
        CitationGraph graph = new CitationGraph(
                "s2:root", metadata.title(), List.of(citing), List.of(reference), 1, 1);

        PaperNode saved = writer.write(metadata, graph, List.of(), PwcData.notFound(), List.of());

        assertThat(saved.citations()).extracting(PaperNode::arxivId).containsExactly("s2:reference");
        assertThat(saved.citedBy()).extracting(PaperNode::arxivId).containsExactly("s2:citing");
    }
}
