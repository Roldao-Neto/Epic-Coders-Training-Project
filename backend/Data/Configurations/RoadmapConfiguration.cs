using backend.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace backend.Data.Configurations;

public class RoadmapConfiguration : IEntityTypeConfiguration<Roadmap>
{
    public void Configure(EntityTypeBuilder<Roadmap> builder)
    {
        builder.Property(roadmap => roadmap.Title).HasColumnType("text");

        builder.HasOne(roadmap => roadmap.Father)
            .WithMany(roadmap => roadmap.Roadmaps)
            .HasForeignKey("FatherId")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(roadmap => roadmap.Videos)
            .WithOne(video => video.Roadmap)
            .HasForeignKey("RoadmapId")
            .OnDelete(DeleteBehavior.Restrict);
    }
}
