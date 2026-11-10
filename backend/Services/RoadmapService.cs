using backend.Authorization;
using backend.Contracts;
using backend.Data;
using backend.Models;

using Microsoft.EntityFrameworkCore;

namespace backend.Services;

public class RoadmapService(AppDbContext db)
{
    private static readonly Viewer AdminViewer = new(0, true);

    public async Task<Roadmap> CreateAsync(RoadmapRequest request, CancellationToken cancellationToken = default)
    {
        var roadmap = new Roadmap { Title = string.Empty, IsOpenAccess = request.IsOpenAccess, Videos = [] };
        Apply(roadmap, request);
        roadmap.Father = await FindParentAsync(request.ParentId, cancellationToken);

        db.Roadmaps.Add(roadmap);
        await db.SaveChangesAsync(cancellationToken);
        return roadmap;
    }

    public async Task<List<Roadmap>> ListAsync(Viewer viewer, CancellationToken cancellationToken = default)
    {
        var authenticated = viewer.AccountId is not null;
        return await ActiveRoadmaps()
            .Where(roadmap => roadmap.Father == null && (authenticated || roadmap.IsOpenAccess))
            .OrderBy(roadmap => roadmap.Position)
            .ThenBy(roadmap => roadmap.Id)
            .ToListAsync(cancellationToken);
    }

    public async Task<Roadmap> GetAsync(int roadmapId, Viewer viewer, CancellationToken cancellationToken = default)
    {
        var authenticated = viewer.AccountId is not null;
        return await ActiveRoadmaps().SingleOrDefaultAsync(roadmap => roadmap.Id == roadmapId && (authenticated || roadmap.IsOpenAccess), cancellationToken)
            ?? throw new NotFoundException("Roadmap not found.");
    }

    public async Task<Roadmap> UpdateAsync(int roadmapId, RoadmapRequest request, CancellationToken cancellationToken = default)
    {
        var roadmap = await GetAsync(roadmapId, AdminViewer, cancellationToken);

        Apply(roadmap, request);
        var parent = await FindParentAsync(request.ParentId, cancellationToken);
        if (parent is not null)
            await EnsureNotDescendantAsync(roadmap.Id, parent, cancellationToken);

        roadmap.Father = parent;
        await db.SaveChangesAsync(cancellationToken);
        return roadmap;
    }

    public async Task DeleteAsync(int roadmapId, CancellationToken cancellationToken = default)
    {
        var roadmap = await GetAsync(roadmapId, AdminViewer, cancellationToken);
        if (roadmap.Roadmaps.Any(child => child.DeletedWhen == null))
            throw new ConflictException("The roadmap still has child roadmaps.");
        if (roadmap.Videos.Any(video => video.DeletedWhen == null))
            throw new ConflictException("The roadmap still has videos; move or delete them first.");

        roadmap.DeletedWhen = DateTime.UtcNow;
        await db.SaveChangesAsync(cancellationToken);
    }

    private IQueryable<Roadmap> ActiveRoadmaps() =>
        db.Roadmaps
            .Include(roadmap => roadmap.Father)
            .Include(roadmap => roadmap.Roadmaps)
            .Include(roadmap => roadmap.Videos)
                .ThenInclude(video => video.Author)
            .Where(roadmap => roadmap.DeletedWhen == null)
            .AsSplitQuery();

    private async Task<Roadmap?> FindParentAsync(int? parentId, CancellationToken cancellationToken)
    {
        if (parentId is null)
            return null;

        return await ActiveRoadmaps().SingleOrDefaultAsync(roadmap => roadmap.Id == parentId, cancellationToken)
            ?? throw new NotFoundException("Parent roadmap not found.");
    }

    private async Task EnsureNotDescendantAsync(int roadmapId, Roadmap parent, CancellationToken cancellationToken)
    {
        var fatherIds = await db.Roadmaps
            .Select(roadmap => new { roadmap.Id, FatherId = EF.Property<int?>(roadmap, "FatherId") })
            .ToDictionaryAsync(roadmap => roadmap.Id, roadmap => roadmap.FatherId, cancellationToken);

        for (int? ancestorId = parent.Id; ancestorId is not null; ancestorId = fatherIds.GetValueOrDefault(ancestorId.Value))
        {
            if (ancestorId == roadmapId)
                throw new ConflictException("A roadmap cannot be nested under itself or its descendants.");
        }
    }

    private static void Apply(Roadmap roadmap, RoadmapRequest request)
    {
        var title = request.Title?.Trim();
        if (string.IsNullOrEmpty(title))
            throw new InvalidInputException("The roadmap title cannot be blank.");

        roadmap.Title = title;
        roadmap.IsOpenAccess = request.IsOpenAccess;
        roadmap.Position = request.Position;
    }
}
