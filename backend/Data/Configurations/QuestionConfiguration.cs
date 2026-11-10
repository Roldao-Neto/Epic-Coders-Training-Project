using backend.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace backend.Data.Configurations;

public class QuestionConfiguration : IEntityTypeConfiguration<Question>
{
    public void Configure(EntityTypeBuilder<Question> builder)
    {
        builder.Property(question => question.Title).HasColumnType("text");
        builder.Property(question => question.QuestionPath).HasColumnType("text");
        builder.Property(question => question.SolutionPath).HasColumnType("text");

        builder.HasOne(question => question.Author)
            .WithMany()
            .HasForeignKey("AuthorId")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(question => question.VideoSolution)
            .WithMany(video => video.Questions)
            .HasForeignKey("VideoSolutionId")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(question => question.Metric)
            .WithOne()
            .HasForeignKey<Metric>("QuestionId")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(question => question.Likes)
            .WithMany(user => user.QuestionLikes)
            .UsingEntity<Dictionary<string, object>>(
                "QuestionLikes",
                user => user.HasOne<User>().WithMany().HasForeignKey("UserId").OnDelete(DeleteBehavior.Restrict),
                question => question.HasOne<Question>().WithMany().HasForeignKey("QuestionId").OnDelete(DeleteBehavior.Restrict),
                join =>
                {
                    join.ToTable("QuestionLikes");
                    join.HasKey("QuestionId", "UserId");
                });

        builder.HasMany(question => question.Dislikes)
            .WithMany(user => user.QuestionDislikes)
            .UsingEntity<Dictionary<string, object>>(
                "QuestionDislikes",
                user => user.HasOne<User>().WithMany().HasForeignKey("UserId").OnDelete(DeleteBehavior.Restrict),
                question => question.HasOne<Question>().WithMany().HasForeignKey("QuestionId").OnDelete(DeleteBehavior.Restrict),
                join =>
                {
                    join.ToTable("QuestionDislikes");
                    join.HasKey("QuestionId", "UserId");
                });
    }
}
