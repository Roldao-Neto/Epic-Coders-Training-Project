# Class Diagram

All private attributes have gets and sets, not shown in the repo.

```mermaid
classDiagram

%% Classes

    class Account{
        <<abstract>>
        %% attributes
        -username: String
        -email: String
        %% -password: String -> MVP GitHub only
        -creation_date: Date
        -last_login: Date

        -is_deleted: Boolean
        -deleted_when: Date

        %% methods
    }

    class User{
        %% attributes
        
        %% methods
    }

    class Admin{
        %% attributes
        
        %% methods
    }

    class Metric{
        %% attributes
        -n_attempts: int
        -n_accepted: int
        -n_wrong_answer: int
        -n_time_limit: int
        -n_memory_limit: int
        -n_runtime_error: int
        -n_compilation_error: int
        -n_idleness_limit_exceeded: int
        -n_security_violation: int

        %% methods 
    }

    class Team{
        %% attributes
        -creation_date: Date
      
        -is_deleted: Boolean
        -deleted_when: Date

        %% methods
    }

    class Study_group{
        %% attributes
        -name: String

        -is_deleted: Boolean
        -deleted_when: Date

        %% methods
    }

    class Question{
      %% attributes
      -title: String
      -question_path: String
      -solution_zip_path: String

      -is_deleted: Boolean
      -deleted_when: Date

      %% methods
    }

    class Video{
      %% attributes
      -url: String
      -duration: <int, int>

      -is_deleted: Boolean
      -deleted_when: Date
      
      %% methods
    }

    class Roadmap{
      %% attributes
      -title: String
      -is_open_access: Boolean

      -is_deleted: Boolean
      -deleted_when: Date

      %% methods
    }

    class Comment{
      %% attributes
      -text: String
      -date: Date
      
      -is_deleted: Boolean
      -deleted_when: Date

      %% methods
    }

%% Relationships

    Account <|-- User
    Account <|-- Admin

    Metric "1" --* "1" User : metric
    Metric "1" --* "1" Team : metric
    Metric "1" --* "1" Question : metric

    Team "*" --> "1" User : creator
    Team "*" --> "1" User : manager
    Team "0..1" <--> "3" User : members

    Study_group "*" --> "1" User : creator
    Study_group "*" --> "1" User : manager
    Study_group "*" <--> "*" User : members

    User "*" --> "*" Question : likes
    User "*" --> "*" Question : dislikes

    Roadmap "0..1" --> "*" Roadmap : roadmaps
    Roadmap "1" --> "*" Video : videos

    Video "0..1" --> "*" Question : questions
    Video "1" --> "*" Comment : comments
    User "*" --> "*" Video : likes
    User "*" --> "*" Video : dislikes

    Comment "0..1" --> "*" Comment : comments
    Comment "1" --> "1" User : author

```