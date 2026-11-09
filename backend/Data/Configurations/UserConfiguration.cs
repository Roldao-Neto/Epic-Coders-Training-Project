using backend.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace backend.Data.Configurations;

public class UserConfiguration : IEntityTypeConfiguration<User>
{
    public void Configure(EntityTypeBuilder<User> builder)
    {
        builder.HasOne(user => user.Metrics)
            .WithOne()
            .HasForeignKey<Metric>("UserId")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(user => user.QuestionSolved)
            .WithMany()
            .UsingEntity<Dictionary<string, object>>(
                "QuestionSolved",
                question => question.HasOne<Question>().WithMany().HasForeignKey("QuestionId").OnDelete(DeleteBehavior.Restrict),
                user => user.HasOne<User>().WithMany().HasForeignKey("UserId").OnDelete(DeleteBehavior.Restrict),
                join =>
                {
                    join.ToTable("QuestionSolved");
                    join.HasKey("UserId", "QuestionId");
                });

        builder.HasMany(user => user.QuestionTried)
            .WithMany()
            .UsingEntity<Dictionary<string, object>>(
                "QuestionTried",
                question => question.HasOne<Question>().WithMany().HasForeignKey("QuestionId").OnDelete(DeleteBehavior.Restrict),
                user => user.HasOne<User>().WithMany().HasForeignKey("UserId").OnDelete(DeleteBehavior.Restrict),
                join =>
                {
                    join.ToTable("QuestionTried");
                    join.HasKey("UserId", "QuestionId");
                });
    }
}
