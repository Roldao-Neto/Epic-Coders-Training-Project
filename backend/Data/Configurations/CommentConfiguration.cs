using backend.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace backend.Data.Configurations;

public class CommentConfiguration : IEntityTypeConfiguration<Comment>
{
    public void Configure(EntityTypeBuilder<Comment> builder)
    {
        builder.Property(comment => comment.Text).HasColumnType("text");

        builder.HasOne(comment => comment.Author)
            .WithMany()
            .HasForeignKey("AuthorId")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(comment => comment.Comments)
            .WithOne(comment => comment.Parent)
            .HasForeignKey("ParentId")
            .OnDelete(DeleteBehavior.Restrict);
    }
}
