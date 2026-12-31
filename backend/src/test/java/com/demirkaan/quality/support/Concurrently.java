package com.demirkaan.quality.support;

import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

/** Starts several requests at the same moment. */
public final class Concurrently {

    private Concurrently() {}

    @SafeVarargs
    public static <T> List<T> run(Callable<T>... tasks) {
        CyclicBarrier start = new CyclicBarrier(tasks.length);
        try (ExecutorService threads = Executors.newFixedThreadPool(tasks.length)) {
            List<Future<T>> results = Stream.of(tasks)
                    .map(task -> threads.submit(() -> {
                        start.await(10, TimeUnit.SECONDS);
                        return task.call();
                    }))
                    .toList();
            return results.stream().map(Concurrently::result).toList();
        }
    }

    private static <T> T result(Future<T> future) {
        try {
            return future.get(60, TimeUnit.SECONDS);
        } catch (Exception e) {
            throw new AssertionError(e);
        }
    }
}
