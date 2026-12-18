package com.DatShop.repository;

import com.DatShop.model.TrendTopic;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TrendTopicRepository extends JpaRepository<TrendTopic, Long> {

    Optional<TrendTopic> findBySlug(String slug);

    List<TrendTopic> findByActiveTrueOrderByNameAsc();
}
