namespace backend.Data.Seeding;

public static class DevSeedData
{
    public const string EmailDomain = "seed.invalid";

    public const string AdminUsername = "seed-admin";
    public const string Ana = "seed-ana";
    public const string Beatriz = "seed-beatriz";
    public const string Carla = "seed-carla";
    public const string Diego = "seed-diego";
    public const string Eva = "seed-eva";

    public static IReadOnlyList<string> Usernames { get; } = [AdminUsername, Ana, Beatriz, Carla, Diego, Eva];

    public static string EmailOf(string username) => $"{username}@{EmailDomain}";

    public static string MarkerEmail => EmailOf(AdminUsername);

    public const string IntroRoadmap = "Introdução à Programação Competitiva";
    public const string GraphsRoadmap = "Grafos";
    public const string TraversalRoadmap = "BFS e DFS";
    public const string ShortestPathsRoadmap = "Caminhos Mínimos";
    public const string DynamicProgrammingRoadmap = "Programação Dinâmica";

    public const string JudgeVideo = "Como funciona o juiz online";
    public const string ComplexityVideo = "Complexidade de tempo";
    public const string BfsVideo = "BFS passo a passo";
    public const string RemovedVideo = "Vídeo removido";
    public const string DijkstraVideo = "Dijkstra explicado";
    public const string FastIoVideo = "Entrada e saída rápida";
    public const string IterativeDfsVideo = "DFS iterativa";
    public const string KnapsackVideo = "Mochila 0/1";
    public const string KnapsackRejectionReason = "Áudio inaudível a partir de 05:00; regrave o trecho.";

    public const string SumQuestion = "Soma de Dois Números";
    public const string WatermelonQuestion = "Watermelon";
    public const string GridPathQuestion = "Menor Caminho na Grade";
    public const string ClassicDijkstraQuestion = "Dijkstra Clássico";
    public const string ComponentsQuestion = "Contando Componentes";
    public const string RemovedQuestion = "Questão removida";

    public const string RecursiveTeam = "Os Recursivos";
    public const string BitwiseTeam = "Bit a Bit";

    public const string GraphStudyGroup = "Grupo de Grafos";
    public const string OldStudyGroup = "Grupo Antigo";
}
