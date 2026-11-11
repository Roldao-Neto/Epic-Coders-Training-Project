using backend.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace backend.Data.Configurations;

public class QuestionTriedConfiguration : IEntityTypeConfiguration<QuestionTried>
{
    public void Configure(EntityTypeBuilder<QuestionTried> builder)
    {
        builder.ToTable("QuestionTried");

        builder.HasOne(tried => tried.User)
            .WithMany(user => user.QuestionTried)
            .HasForeignKey("UserId")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(tried => tried.Question)
            .WithMany()
            .HasForeignKey("QuestionId")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasKey("UserId", "QuestionId");
    }
}
