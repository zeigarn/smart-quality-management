package com.demirkaan.quality.correctiveaction;

import com.demirkaan.quality.shared.Access;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.Page;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Component
@Transactional(readOnly = true)
@Access.Staff
class CorrectiveActionQueries {

    record ActionListItem(
            UUID id,
            long number,
            String title,
            ActionStatus status,
            String ownerName,
            Instant openedAt,
            int openTasks,
            @Nullable LocalDate nextDueOn,
            boolean overdue) {}

    record ActionView(
            UUID id,
            long number,
            String title,
            ActionStatus status,
            @Nullable String rootCause,
            UUID ownerId,
            String ownerName,
            String openedByName,
            Instant openedAt,
            @Nullable String verifiedByName,
            @Nullable Instant verifiedAt,
            @Nullable String verificationNote,
            int version,
            List<TaskView> tasks) {}

    record TaskView(
            UUID id,
            UUID actionId,
            long actionNumber,
            String actionTitle,
            ActionStatus actionStatus,
            String description,
            UUID assigneeId,
            String assigneeName,
            LocalDate dueOn,
            boolean overdue,
            @Nullable String completedByName,
            @Nullable Instant completedAt,
            @Nullable String completionNote) {}

    private static final String FILTER = """
            where (:q = '' or position(lower(:q) in lower(
                'CA-' || lpad(a.number::text, greatest(5, length(a.number::text)), '0') || ' ' || a.title)) > 0)
              and (cast(:status as text) is null or a.status = :status)
              and (not :open or a.status <> 'CLOSED')
            """;
    private static final String TASKS = """
            select t.*, a.id as action_id, a.number as action_number, a.title as action_title,
                   a.status as action_status, p.full_name as assignee_name, c.full_name as completed_by_name,
                   t.completed_at is null and t.due_on < :today as overdue
            from action_task t
            join corrective_action a on a.id = t.corrective_action_id
            join app_user p on p.id = t.assignee_id
            left join app_user c on c.id = t.completed_by
            """;

    private final JdbcClient jdbc;
    private final Clock clock;

    CorrectiveActionQueries(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    public Page<ActionListItem> list(@Nullable String q, @Nullable ActionStatus status, boolean open, int page) {
        String search = q == null ? "" : q.strip();
        String statusName = status == null ? null : status.name();
        List<ActionListItem> items = jdbc.sql("""
                        select a.*, o.full_name as owner_name, coalesce(t.open_tasks, 0) as open_tasks, t.next_due_on,
                               coalesce(t.next_due_on < :today, false) as overdue
                        from corrective_action a
                        join app_user o on o.id = a.owner_id
                        left join lateral (
                          select count(*)::int as open_tasks, min(due_on) as next_due_on from action_task
                          where corrective_action_id = a.id and completed_at is null
                        ) t on true
                        """ + FILTER + " order by a.number desc limit :size offset :offset")
                .param("q", search)
                .param("status", statusName)
                .param("open", open)
                .param("today", LocalDate.now(clock))
                .param("size", Page.SIZE)
                .param("offset", Page.offset(page))
                .query(ActionListItem.class)
                .list();
        long total = jdbc.sql("select count(*) from corrective_action a " + FILTER)
                .param("q", search)
                .param("status", statusName)
                .param("open", open)
                .query(Long.class)
                .single();
        return Page.of(items, total, page);
    }

    /** Two queries, but one state. Otherwise the newest version could come with an older list of tasks. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ActionView get(UUID id) {
        List<TaskView> tasks = jdbc.sql(TASKS + " where a.id = :id order by t.due_on, t.id")
                .param("id", id)
                .param("today", LocalDate.now(clock))
                .query(TaskView.class)
                .list();
        return jdbc.sql("""
                        select a.*, o.full_name as owner_name, b.full_name as opened_by_name, v.full_name as verified_by_name
                        from corrective_action a
                        join app_user o on o.id = a.owner_id
                        join app_user b on b.id = a.opened_by
                        left join app_user v on v.id = a.verified_by
                        where a.id = :id
                        """)
                .param("id", id)
                .query((row, n) -> new ActionView(
                        id,
                        row.getLong("number"),
                        row.getString("title"),
                        ActionStatus.valueOf(row.getString("status")),
                        row.getString("root_cause"),
                        row.getObject("owner_id", UUID.class),
                        row.getString("owner_name"),
                        row.getString("opened_by_name"),
                        row.getTimestamp("opened_at").toInstant(),
                        row.getString("verified_by_name"),
                        row.getTimestamp("verified_at") == null
                                ? null
                                : row.getTimestamp("verified_at").toInstant(),
                        row.getString("verification_note"),
                        row.getInt("version"),
                        tasks))
                .optional()
                .orElseThrow(() -> ApiException.notFound("The corrective action"));
    }

    public List<TaskView> openTasksOf(UUID userId) {
        return jdbc.sql(TASKS + " where t.assignee_id = :user and t.completed_at is null order by t.due_on, t.id")
                .param("user", userId)
                .param("today", LocalDate.now(clock))
                .query(TaskView.class)
                .list();
    }
}
