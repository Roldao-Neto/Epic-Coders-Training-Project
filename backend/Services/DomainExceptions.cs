namespace backend.Services;

public abstract class DomainException(string message) : Exception(message);

public class NotFoundException(string message) : DomainException(message);

public class ForbiddenException(string message) : DomainException(message);

public class ConflictException(string message) : DomainException(message);

public class InvalidInputException(string message) : DomainException(message);
