using backend.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace backend.Data.Configurations;

public class VideoConfiguration : IEntityTypeConfiguration<Video>
{
    public void Configure(EntityTypeBuilder<Video> builder)
    {
        builder.Property(video => video.Url).HasColumnType("text");
        builder.Property(video => video.Title).HasColumnType("text");
        builder.Property(video => video.RejectionReason).HasColumnType("text");

        builder.HasOne(video => video.Author)
            .WithMany()
            .HasForeignKey("AuthorId")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(video => video.Comments)
            .WithOne()
            .HasForeignKey("VideoId")
            .IsRequired()
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(video => video.Likes)
            .WithMany(user => user.VideoLikes)
            .UsingEntity<Dictionary<string, object>>(
                "VideoLikes",
                user => user.HasOne<User>().WithMany().HasForeignKey("UserId").OnDelete(DeleteBehavior.Restrict),
                video => video.HasOne<Video>().WithMany().HasForeignKey("VideoId").OnDelete(DeleteBehavior.Restrict),
                join =>
                {
                    join.ToTable("VideoLikes");
                    join.HasKey("VideoId", "UserId");
                });

        builder.HasMany(video => video.Dislikes)
            .WithMany(user => user.VideoDislikes)
            .UsingEntity<Dictionary<string, object>>(
                "VideoDislikes",
                user => user.HasOne<User>().WithMany().HasForeignKey("UserId").OnDelete(DeleteBehavior.Restrict),
                video => video.HasOne<Video>().WithMany().HasForeignKey("VideoId").OnDelete(DeleteBehavior.Restrict),
                join =>
                {
                    join.ToTable("VideoDislikes");
                    join.HasKey("VideoId", "UserId");
                });
    }
}
